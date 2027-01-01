import type { CsvImportState } from "../../../../src/core/messages";

export const idle: CsvImportState = {
  running: false,
  done: 0,
  total: 0,
  waiting: 0,
  generation: 0,
  files: [],
  finishedAt: null,
};
