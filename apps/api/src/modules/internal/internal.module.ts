import { Module } from '@nestjs/common';
import { CredentialsModule } from '../credentials/credentials.module';
import { InternalController } from './internal.controller';

@Module({
  imports: [CredentialsModule],
  controllers: [InternalController],
})
export class InternalModule {}
