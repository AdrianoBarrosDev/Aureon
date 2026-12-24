export interface JsonImportResult {
  imported: {
    categories: number;
    creditCards: number;
    creditCardInvoices: number;
    recurringRules: number;
    recurringExclusions: number;
    incomes: number;
    expenses: number;
    cashTransactions: number;
    assets: number;
    assetPrices: number;
    investmentTransactions: number;
    investmentPositions: number;
    dividends: number;
    fixedIncomeInvestments: number;
    patrimonialSnapshots: number;
    userSettings: number;
  };
  importedAt: string;
}

export interface JsonExportPreview {
  version: string;
  exportDate: string;
  appVersion: string;
  counts: {
    categories: number;
    creditCards: number;
    recurringRules: number;
    incomes: number;
    expenses: number;
    cashTransactions: number;
    assets: number;
    assetPrices: number;
    investmentTransactions: number;
    dividends: number;
    fixedIncomeInvestments: number;
    patrimonialSnapshots: number;
  };
}
