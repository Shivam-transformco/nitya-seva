/**
 * Nitya Seva → Google Sheet
 *
 * Fills one tab with every pledge and one tab per team update ("Pledges to close", …), straight
 * from the portal. Tabs the portal adds later appear on their own. Edits made in these tabs are
 * overwritten on the next refresh; add your own tabs for notes.
 *
 * Setup (once):
 *   1. On the server's Vercel project, set SHEETS_SECRET to a long random value
 *      (e.g. `openssl rand -hex 24`) and redeploy.
 *   2. In the Google Sheet: Extensions → Apps Script. Replace everything with this file and save.
 *   3. Reload the sheet. A "Nitya Seva" menu appears.
 *   4. Nitya Seva → Set access key…, paste the SHEETS_SECRET value, and allow the permissions
 *      Google asks for (to fetch from the portal and edit this sheet).
 *   5. Nitya Seva → Refresh every hour.
 *
 * The key is kept in the script's properties, not in any cell, so people who can only view the
 * sheet can't see it. Anyone who can edit the sheet can open the script, so share edit access
 * only with people you'd trust with the key. If it leaks, change SHEETS_SECRET on Vercel and set
 * the new key here.
 */

const API_URL = "https://nityasevaserver.iskconjiasarai.com/api/sheets";
const KEY_PROPERTY = "NITYA_SEVA_SHEETS_KEY";
const MAX_COLUMN_WIDTH = 320;
const FORMATS = { money: "₹#,##0", number: "0", date: "d mmm yyyy" };

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Nitya Seva")
    .addItem("Refresh now", "refresh")
    .addSeparator()
    .addItem("Set access key…", "setKey")
    .addItem("Refresh every hour", "refreshHourly")
    .addItem("Stop refreshing by itself", "stopRefreshing")
    .addToUi();
}

function setKey() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt("Nitya Seva access key", "Paste the SHEETS_SECRET value set on the server.", ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().setProperty(KEY_PROPERTY, answer.getResponseText().trim());
  refresh();
}

function refreshHourly() {
  stopRefreshing();
  ScriptApp.newTrigger("refresh").timeBased().everyHours(1).create();
  refresh();
  SpreadsheetApp.getActive().toast("This sheet will refresh every hour.", "Nitya Seva");
}

function stopRefreshing() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "refresh")
    .forEach((t) => ScriptApp.deleteTrigger(t));
}

function refresh() {
  const key = PropertiesService.getScriptProperties().getProperty(KEY_PROPERTY);
  if (!key) throw new Error("Set the access key first: Nitya Seva → Set access key…");
  const res = UrlFetchApp.fetch(API_URL, { headers: { Authorization: "Bearer " + key }, muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code === 403) throw new Error("The portal refused the access key. Check it matches SHEETS_SECRET on the server.");
  if (code !== 200) throw new Error("The portal didn't answer properly (" + code + "). Try again in a few minutes.");

  const data = JSON.parse(res.getContentText()).data;
  const ss = SpreadsheetApp.getActive();
  const updated = Utilities.formatDate(new Date(data.updatedAt), "Asia/Kolkata", "d MMM yyyy, h:mm a");
  data.tabs.forEach((tab, i) => writeTab(ss, tab, i, updated));
  ss.toast("Updated " + updated, "Nitya Seva");
}

function writeTab(ss, tab, index, updated) {
  const sheet = ss.getSheetByName(tab.name) || ss.insertSheet(tab.name, index);
  const cols = tab.columns;
  const width = cols.length;
  const values = [cols.map((c) => c.name)].concat(tab.rows.map((row) => row.map((v, j) => cell(v, cols[j].type))));

  if (sheet.getFilter()) sheet.getFilter().remove();
  sheet.getBandings().forEach((b) => b.remove());
  sheet.clear();
  sheet.setHiddenGridlines(true);
  const all = sheet.getRange(1, 1, values.length, width);
  all.setValues(values).setVerticalAlignment("middle").setFontFamily("Arial").setFontSize(10);
  all.setBorder(true, true, true, true, true, true, "#e4dccf", SpreadsheetApp.BorderStyle.SOLID);

  sheet
    .getRange(1, 1, 1, width)
    .setFontWeight("bold")
    .setFontColor("#ffffff")
    .setBackground("#7a2e2e")
    .setWrap(true)
    .setVerticalAlignment("middle");
  sheet.setRowHeight(1, 34);
  sheet.setFrozenRows(1);
  sheet.setFrozenColumns(tab.frozenColumns || 1);

  if (tab.rows.length) {
    const body = sheet.getRange(2, 1, tab.rows.length, width);
    body.setBackgrounds(backgrounds(tab));
    cols.forEach((c, j) => {
      const column = sheet.getRange(2, j + 1, tab.rows.length);
      if (FORMATS[c.type]) column.setNumberFormat(FORMATS[c.type]);
      if (c.type === "date" || c.type === "link" || c.colors) column.setHorizontalAlignment("center");
      if (c.colors) column.setFontWeight("bold");
      column.setWrap(Boolean(c.wrap));
    });
    groupStarts(tab).forEach((r) => {
      sheet.getRange(r + 2, 1, 1, width).setBorder(true, null, null, null, null, null, "#7a2e2e", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    });
    if (tab.groupBy) sheet.getRange(2, cols.findIndex((c) => c.name === tab.groupBy) + 1, tab.rows.length).setFontWeight("bold");
  }

  all.createFilter();
  sheet.getRange(1, 1).setNote("Updated " + updated + " from the Nitya Seva portal. Changes here are replaced on the next refresh.");

  cols.forEach((c, j) => {
    if (c.width) sheet.setColumnWidth(j + 1, c.width);
    else {
      sheet.autoResizeColumn(j + 1);
      sheet.setColumnWidth(j + 1, Math.min(MAX_COLUMN_WIDTH, sheet.getColumnWidth(j + 1) + 16));
    }
  });
}

/** Indexes of rows that start a new block of the grouping column. */
function groupStarts(tab) {
  if (!tab.groupBy) return [];
  const g = tab.columns.findIndex((c) => c.name === tab.groupBy);
  return tab.rows.map((row, i) => (i > 0 && row[g] !== tab.rows[i - 1][g] ? i : -1)).filter((i) => i > 0);
}

/** Alternating shade per block (or per row without grouping), with coloured cells on top. */
function backgrounds(tab) {
  const g = tab.groupBy ? tab.columns.findIndex((c) => c.name === tab.groupBy) : -1;
  let shade = false;
  return tab.rows.map((row, i) => {
    shade = g >= 0 ? (i > 0 && row[g] !== tab.rows[i - 1][g] ? !shade : shade) : i % 2 === 1;
    const base = shade ? "#faf5ec" : "#ffffff";
    return row.map((v, j) => (tab.columns[j].colors && tab.columns[j].colors[v]) || base);
  });
}

/** One value as the sheet should hold it. Text that looks like a formula (or a +91 number) stays text. */
function cell(value, type) {
  if (value === null || value === undefined || value === "") return "";
  if (type === "date") {
    const [y, m, d] = String(value).split("-").map(Number);
    return "=DATE(" + y + "," + m + "," + d + ")";
  }
  if (type === "link") return '=HYPERLINK("' + String(value).replace(/"/g, '""') + '","Open")';
  if (typeof value === "number") return value;
  const text = String(value);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}
