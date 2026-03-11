import { Controller, Get, Res } from '@nestjs/common';
import { AppService } from './app.service';
import express from 'express';
import { join } from 'path';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello() {
    return this.appService.getHello();
  }

  @Get('hello')
  getIndex(@Res() res: express.Response) {
    res.sendFile(join(__dirname, '../../client/index.html'));
  }
}
