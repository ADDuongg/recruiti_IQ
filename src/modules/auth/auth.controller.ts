import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import CurrentUser from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type JwtPayload from './jwt-payload.type';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import type { Request } from 'express';

type AuditContextRequest = Request & {
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
};

@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  register(@Req() req: AuditContextRequest, @Body() dto: RegisterDto) {
    return this.authService.register(dto, {
      httpMethod: req.method,
      requestPath: req.path,
      ipAddress: req.ipAddress,
      userAgent: req.userAgent,
      requestId: req.requestId,
    });
  }

  @Public()
  @Post('login')
  login(@Req() req: AuditContextRequest, @Body() dto: LoginDto) {
    return this.authService.login(dto, {
      httpMethod: req.method,
      requestPath: req.path,
      ipAddress: req.ipAddress,
      userAgent: req.userAgent,
      requestId: req.requestId,
    });
  }

  @Public()
  @Post('refresh')
  refresh(@Req() req: AuditContextRequest, @Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto.refreshToken, {
      httpMethod: req.method,
      requestPath: req.path,
      ipAddress: req.ipAddress,
      userAgent: req.userAgent,
      requestId: req.requestId,
    });
  }

  @Post('logout')
  logout(@Req() req: AuditContextRequest, @CurrentUser() payload: JwtPayload) {
    return this.authService.logout(payload, {
      httpMethod: req.method,
      requestPath: req.path,
      ipAddress: req.ipAddress,
      userAgent: req.userAgent,
      requestId: req.requestId,
    });
  }

  @Get('me')
  me(@CurrentUser() payload: JwtPayload) {
    return this.authService.getMe(payload.sub, payload.organizationId);
  }
}
