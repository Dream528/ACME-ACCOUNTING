import { Injectable } from '@nestjs/common';
import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import { promisify } from 'util';

const readdir = promisify(fs.readdir);
const readFile = promisify(fs.readFile);
const writeFile = promisify(fs.writeFile);

@Injectable()
export class ReportsService {
  private states = {
    accounts: 'idle',
    yearly: 'idle',
    fs: 'idle',
  };

  private metrics = {
    accounts: { startTime: 0, endTime: 0, duration: 0, recordsProcessed: 0 },
    yearly: { startTime: 0, endTime: 0, duration: 0, recordsProcessed: 0 },
    fs: { startTime: 0, endTime: 0, duration: 0, recordsProcessed: 0 },
  };

  state(scope: string) {
    return this.states[scope];
  }

  getMetrics(scope: string) {
    return this.metrics[scope];
  }

  getAllMetrics() {
    return this.metrics;
  }

  async accounts() {
    this.states.accounts = 'starting';
    this.metrics.accounts.startTime = performance.now();
    
    try {
      const tmpDir = 'tmp';
      const outputFile = 'out/accounts.csv';
      const accountBalances: Record<string, number> = {};
      
      // Read all files in parallel
      const files = await readdir(tmpDir);
      const csvFiles = files.filter(file => file.endsWith('.csv'));
      
      // Process files in parallel for better performance
      const filePromises = csvFiles.map(async (file) => {
        const content = await readFile(path.join(tmpDir, file), 'utf-8');
        const lines = content.trim().split('\n');
        
        for (const line of lines) {
          const [, account, , debit, credit] = line.split(',');
          if (!accountBalances[account]) {
            accountBalances[account] = 0;
          }
          accountBalances[account] +=
            parseFloat(String(debit || 0)) - parseFloat(String(credit || 0));
        }
      });
      
      await Promise.all(filePromises);
      
      const output = ['Account,Balance'];
      for (const [account, balance] of Object.entries(accountBalances)) {
        output.push(`${account},${balance.toFixed(2)}`);
      }
      
      await writeFile(outputFile, output.join('\n'));
      
      this.metrics.accounts.endTime = performance.now();
      this.metrics.accounts.duration = this.metrics.accounts.endTime - this.metrics.accounts.startTime;
      this.metrics.accounts.recordsProcessed = Object.keys(accountBalances).length;
      
      this.states.accounts = `finished in ${(this.metrics.accounts.duration / 1000).toFixed(2)}s`;
    } catch (error) {
      this.states.accounts = `error: ${error.message}`;
      throw error;
    }
  }

  async yearly() {
    this.states.yearly = 'starting';
    this.metrics.yearly.startTime = performance.now();
    
    try {
      const tmpDir = 'tmp';
      const outputFile = 'out/yearly.csv';
      const cashByYear: Record<string, number> = {};
      
      // Read all files in parallel
      const files = await readdir(tmpDir);
      const csvFiles = files.filter(file => file.endsWith('.csv') && file !== 'yearly.csv');
      
      // Process files in parallel for better performance
      const filePromises = csvFiles.map(async (file) => {
        const content = await readFile(path.join(tmpDir, file), 'utf-8');
        const lines = content.trim().split('\n');
        
        for (const line of lines) {
          const [date, account, , debit, credit] = line.split(',');
          if (account === 'Cash') {
            const year = new Date(date).getFullYear();
            if (!cashByYear[year]) {
              cashByYear[year] = 0;
            }
            cashByYear[year] +=
              parseFloat(String(debit || 0)) - parseFloat(String(credit || 0));
          }
        }
      });
      
      await Promise.all(filePromises);
      
      const output = ['Financial Year,Cash Balance'];
      Object.keys(cashByYear)
        .sort()
        .forEach((year) => {
          output.push(`${year},${cashByYear[year].toFixed(2)}`);
        });
      
      await writeFile(outputFile, output.join('\n'));
      
      this.metrics.yearly.endTime = performance.now();
      this.metrics.yearly.duration = this.metrics.yearly.endTime - this.metrics.yearly.startTime;
      this.metrics.yearly.recordsProcessed = Object.keys(cashByYear).length;
      
      this.states.yearly = `finished in ${(this.metrics.yearly.duration / 1000).toFixed(2)}s`;
    } catch (error) {
      this.states.yearly = `error: ${error.message}`;
      throw error;
    }
  }

  async fs() {
    this.states.fs = 'starting';
    this.metrics.fs.startTime = performance.now();
    
    try {
      const tmpDir = 'tmp';
      const outputFile = 'out/fs.csv';
      const categories = {
        'Income Statement': {
          Revenues: ['Sales Revenue'],
          Expenses: [
            'Cost of Goods Sold',
            'Salaries Expense',
            'Rent Expense',
            'Utilities Expense',
            'Interest Expense',
            'Tax Expense',
          ],
        },
        'Balance Sheet': {
          Assets: [
            'Cash',
            'Accounts Receivable',
            'Inventory',
            'Fixed Assets',
            'Prepaid Expenses',
          ],
          Liabilities: [
            'Accounts Payable',
            'Loan Payable',
            'Sales Tax Payable',
            'Accrued Liabilities',
            'Unearned Revenue',
            'Dividends Payable',
          ],
          Equity: ['Common Stock', 'Retained Earnings'],
        },
      };
      const balances: Record<string, number> = {};
      for (const section of Object.values(categories)) {
        for (const group of Object.values(section)) {
          for (const account of group) {
            balances[account] = 0;
          }
        }
      }
      
      // Read all files in parallel
      const files = await readdir(tmpDir);
      const csvFiles = files.filter(file => file.endsWith('.csv') && file !== 'fs.csv');
      
      // Process files in parallel for better performance
      const filePromises = csvFiles.map(async (file) => {
        const content = await readFile(path.join(tmpDir, file), 'utf-8');
        const lines = content.trim().split('\n');

        for (const line of lines) {
          const [, account, , debit, credit] = line.split(',');

          if (balances.hasOwnProperty(account)) {
            balances[account] +=
              parseFloat(String(debit || 0)) - parseFloat(String(credit || 0));
          }
        }
      });
      
      await Promise.all(filePromises);

      const output: string[] = [];
      output.push('Basic Financial Statement');
      output.push('');
      output.push('Income Statement');
      let totalRevenue = 0;
      let totalExpenses = 0;
      for (const account of categories['Income Statement']['Revenues']) {
        const value = balances[account] || 0;
        output.push(`${account},${value.toFixed(2)}`);
        totalRevenue += value;
      }
      for (const account of categories['Income Statement']['Expenses']) {
        const value = balances[account] || 0;
        output.push(`${account},${value.toFixed(2)}`);
        totalExpenses += value;
      }
      output.push(`Net Income,${(totalRevenue - totalExpenses).toFixed(2)}`);
      output.push('');
      output.push('Balance Sheet');
      let totalAssets = 0;
      let totalLiabilities = 0;
      let totalEquity = 0;
      output.push('Assets');
      for (const account of categories['Balance Sheet']['Assets']) {
        const value = balances[account] || 0;
        output.push(`${account},${value.toFixed(2)}`);
        totalAssets += value;
      }
      output.push(`Total Assets,${totalAssets.toFixed(2)}`);
      output.push('');
      output.push('Liabilities');
      for (const account of categories['Balance Sheet']['Liabilities']) {
        const value = balances[account] || 0;
        output.push(`${account},${value.toFixed(2)}`);
        totalLiabilities += value;
      }
      output.push(`Total Liabilities,${totalLiabilities.toFixed(2)}`);
      output.push('');
      output.push('Equity');
      for (const account of categories['Balance Sheet']['Equity']) {
        const value = balances[account] || 0;
        output.push(`${account},${value.toFixed(2)}`);
        totalEquity += value;
      }
      output.push(
        `Retained Earnings (Net Income),${(totalRevenue - totalExpenses).toFixed(2)}`,
      );
      totalEquity += totalRevenue - totalExpenses;
      output.push(`Total Equity,${totalEquity.toFixed(2)}`);
      output.push('');
      output.push(
        `Assets = Liabilities + Equity, ${totalAssets.toFixed(2)} = ${(totalLiabilities + totalEquity).toFixed(2)}`,
      );
      
      await writeFile(outputFile, output.join('\n'));
      
      this.metrics.fs.endTime = performance.now();
      this.metrics.fs.duration = this.metrics.fs.endTime - this.metrics.fs.startTime;
      this.metrics.fs.recordsProcessed = Object.keys(balances).length;
      
      this.states.fs = `finished in ${(this.metrics.fs.duration / 1000).toFixed(2)}s`;
    } catch (error) {
      this.states.fs = `error: ${error.message}`;
      throw error;
    }
  }
}
