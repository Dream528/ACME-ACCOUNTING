import { Controller, Get, Post, HttpCode } from '@nestjs/common';
import { ReportsService } from './reports.service';

@Controller('api/v1/reports')
export class ReportsController {
  constructor(private reportsService: ReportsService) {}

  @Get()
  report() {
    return {
      'accounts.csv': this.reportsService.state('accounts'),
      'yearly.csv': this.reportsService.state('yearly'),
      'fs.csv': this.reportsService.state('fs'),
    };
  }

  @Get('metrics')
  metrics() {
    return this.reportsService.getAllMetrics();
  }

  @Post()
  @HttpCode(202)
  generate() {
    // Start processing in background - don't wait for completion
    this.reportsService.accounts().catch(console.error);
    this.reportsService.yearly().catch(console.error);
    this.reportsService.fs().catch(console.error);
    
    return { 
      message: 'Report generation started in background',
      status: 'processing',
      checkStatus: '/api/v1/reports'
    };
  }
}
