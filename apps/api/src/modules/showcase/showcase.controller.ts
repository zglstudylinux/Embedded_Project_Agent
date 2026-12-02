import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ShowcaseService } from './showcase.service';

@Controller('showcase-projects')
export class ShowcaseController {
  constructor(private readonly service: ShowcaseService) {}

  @Get()
  list(@Query('mcu') mcu?: string, @Query('tag') tag?: string) {
    return this.service.list({ mcu, tag });
  }

  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.service.detail(slug);
  }

  @Post(':slug/context')
  context(@Param('slug') slug: string) {
    return this.service.buildAgentContext(slug);
  }
}
