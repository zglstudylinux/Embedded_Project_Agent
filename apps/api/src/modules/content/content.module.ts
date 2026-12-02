import { Module } from '@nestjs/common';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { CoverService } from './cover.service';

@Module({
  controllers: [ContentController],
  providers: [ContentService, CoverService],
  exports: [ContentService, CoverService],
})
export class ContentModule {}
