import { Controller, Get } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator';

@Controller()
export class AppController {
  @Public()
  @Get()
  index() {
    return {
      ok: true,
      name: 'Bragança Higi&Clean API',
      message: 'API online. Use os endpoints abaixo ou abra o site em http://localhost:5173',
      endpoints: {
        health: 'GET /api/v1/health',
        login: 'POST /api/v1/auth/login',
        me: 'GET /api/v1/auth/me',
        dashboard: 'GET /api/v1/dashboard/summary',
        customers: 'GET /api/v1/customers',
      },
    };
  }

  @Public()
  @Get('health')
  health() {
    return {
      ok: true,
      name: 'Bragança Higi&Clean API',
      ts: new Date().toISOString(),
    };
  }
}