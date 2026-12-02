import { Module } from '@nestjs/common';
import { CredentialsModule } from '../credentials/credentials.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { InternalController } from './internal.controller';

@Module({
  imports: [CredentialsModule, KnowledgeModule],
  controllers: [InternalController],
})
export class InternalModule {}
