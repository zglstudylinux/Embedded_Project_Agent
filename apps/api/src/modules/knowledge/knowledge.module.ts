import { Module } from '@nestjs/common';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeService } from './knowledge.service';
import { IngestionService } from './ingestion.service';
import { RetrievalService } from './retrieval.service';
import { EmbeddingService } from './embedding.service';

@Module({
  controllers: [KnowledgeController],
  providers: [KnowledgeService, IngestionService, RetrievalService, EmbeddingService],
  exports: [KnowledgeService, RetrievalService, EmbeddingService],
})
export class KnowledgeModule {}
