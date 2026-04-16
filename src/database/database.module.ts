import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EnvService } from '../config/env/env.service';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: (env: EnvService) => ({
        type: 'postgres',
        url: env.databaseUrl,
        autoLoadEntities: true,
        synchronize: env.nodeEnv === 'development',
        logging: env.nodeEnv === 'development',
      }),
      inject: [EnvService],
    }),
  ],
})
export class DatabaseModule {}
