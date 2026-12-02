import { Module } from '@nestjs/common';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeService } from './knowledge.service';
import { RagflowClient } from './ragflow.client';

@Module({
  controllers: [KnowledgeController],
  providers: [KnowledgeService, RagflowClient],
  exports: [KnowledgeService, RagflowClient],
})
export class KnowledgeModule {}
