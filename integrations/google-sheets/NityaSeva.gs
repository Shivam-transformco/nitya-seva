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
  const width = tab.columns.length;
  const values = [tab.columns.map((c) => c.name)].concat(tab.rows.map((row) => row.map((v, j) => cell(v, tab.columns[j].type))));

  if (sheet.getFilter()) sheet.getFilter().remove();
  sheet.clear();
  const all = sheet.getRange(1, 1, values.length, width);
  all.setValues(values).setVerticalAlignment("top");

  tab.columns.forEach((c, j) => {
    if (FORMATS[c.type] && values.length > 1) sheet.getRange(2, j + 1, values.length - 1).setNumberFormat(FORMATS[c.type]);
  });
  sheet.getRange(1, 1, 1, width).setFontWeight("bold").setBackground("#f3e6d3").setWrap(true);
  sheet.setFrozenRows(1);
  sheet.setFrozenColumns(tab.columns[0].name === "Sevak" ? 1 : 2);
  all.createFilter();
  sheet.getRange(1, 1).setNote("Updated " + updated + " from the Nitya Seva portal. Changes here are replaced on the next refresh.");

  sheet.autoResizeColumns(1, width);
  for (let j = 1; j <= width; j++) {
    if (sheet.getColumnWidth(j) > MAX_COLUMN_WIDTH) sheet.setColumnWidth(j, MAX_COLUMN_WIDTH);
  }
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
