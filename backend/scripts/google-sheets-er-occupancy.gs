const ER_OCCUPANCY_HEADERS = {
  arrivalDate: "ER ARRIVAL DATE",
  arrivalTime: "ER ARRIVAL TIME",
  exitDate: "ER EXIT DATE",
  exitTime: "ER EXIT TIME",
};

function installErOccupancyTriggers() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  findErOccupancySheet_(spreadsheet);
  PropertiesService.getScriptProperties().setProperty("ER_OCCUPANCY_SPREADSHEET_ID", spreadsheet.getId());

  ScriptApp.getProjectTriggers()
    .filter((trigger) => ["onErSheetEdit", "syncErOccupancy"].includes(trigger.getHandlerFunction()))
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));

  ScriptApp.newTrigger("onErSheetEdit").forSpreadsheet(spreadsheet).onEdit().create();
  ScriptApp.newTrigger("syncErOccupancy").timeBased().everyMinutes(1).create();
  syncErOccupancy();
}

function onErSheetEdit(event) {
  if (!event || !event.range) return;

  const sheet = event.range.getSheet();
  const columns = getErOccupancyColumns_(sheet);
  if (!columns) return;

  const firstEditedColumn = event.range.getColumn();
  const lastEditedColumn = firstEditedColumn + event.range.getNumColumns() - 1;
  const occupancyColumns = Object.keys(columns).map((key) => columns[key]);
  const touchesOccupancy = occupancyColumns.some((column) =>
    column >= firstEditedColumn && column <= lastEditedColumn
  );
  if (touchesOccupancy) syncErOccupancy();
}

function syncErOccupancy() {
  const spreadsheetId = PropertiesService.getScriptProperties().getProperty("ER_OCCUPANCY_SPREADSHEET_ID");
  if (!spreadsheetId) throw new Error("Run installErOccupancyTriggers before syncing.");
  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  const sheet = findErOccupancySheet_(spreadsheet);
  const columns = getErOccupancyColumns_(sheet);
  const lastRow = sheet.getLastRow();
  let occupiedBeds = 0;

  if (lastRow > 1) {
    const rowCount = lastRow - 1;
    const arrivalDates = sheet.getRange(2, columns.arrivalDate, rowCount, 1).getValues();
    const arrivalTimes = sheet.getRange(2, columns.arrivalTime, rowCount, 1).getValues();
    const exitDates = sheet.getRange(2, columns.exitDate, rowCount, 1).getValues();
    const exitTimes = sheet.getRange(2, columns.exitTime, rowCount, 1).getValues();

    for (let index = 0; index < rowCount; index += 1) {
      const hasArrived = hasSheetValue_(arrivalDates[index][0]) && hasSheetValue_(arrivalTimes[index][0]);
      const hasExited = hasSheetValue_(exitDates[index][0]) && hasSheetValue_(exitTimes[index][0]);
      if (hasArrived && !hasExited) occupiedBeds += 1;
    }
  }

  const properties = PropertiesService.getScriptProperties();
  const apiUrl = properties.getProperty("ER_OCCUPANCY_API_URL");
  const secret = properties.getProperty("ER_OCCUPANCY_SYNC_SECRET");
  if (!apiUrl || !secret) throw new Error("ER occupancy integration is missing its script properties.");
  const parsedApiUrl = new URL(apiUrl);
  if (
    parsedApiUrl.protocol !== "https:"
    || parsedApiUrl.pathname !== "/api/integrations/emergency-department/occupancy"
    || parsedApiUrl.search
    || parsedApiUrl.hash
  ) {
    throw new Error("ER_OCCUPANCY_API_URL must be the HTTPS occupancy integration endpoint.");
  }

  const response = UrlFetchApp.fetch(apiUrl, {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: `Bearer ${secret}` },
    payload: JSON.stringify({ occupiedBeds }),
    muteHttpExceptions: true,
  });
  const statusCode = response.getResponseCode();
  if (statusCode < 200 || statusCode >= 300) {
    throw new Error(`ER occupancy sync failed with HTTP ${statusCode}.`);
  }
}

function findErOccupancySheet_(spreadsheet) {
  const matches = spreadsheet.getSheets().filter((sheet) => getErOccupancyColumns_(sheet));
  if (matches.length !== 1) {
    throw new Error("Expected exactly one sheet tab with the four ER arrival/exit headers.");
  }
  return matches[0];
}

function getErOccupancyColumns_(sheet) {
  const lastColumn = sheet.getLastColumn();
  if (lastColumn === 0) return null;

  const headers = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0]
    .map((header) => String(header).trim().toUpperCase());
  const columns = {};
  for (const [key, header] of Object.entries(ER_OCCUPANCY_HEADERS)) {
    const index = headers.indexOf(header);
    if (index < 0 || headers.lastIndexOf(header) !== index) return null;
    columns[key] = index + 1;
  }
  return columns;
}

function hasSheetValue_(value) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}
