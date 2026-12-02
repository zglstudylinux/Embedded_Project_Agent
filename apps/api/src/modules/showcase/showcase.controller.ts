import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Public } from '../auth/auth.guard';
import { ShowcaseService } from './showcase.service';

@Controller('showcase-projects')
export class ShowcaseController {
  constructor(private readonly service: ShowcaseService) {}

  @Public()
  @Get()
  list(@Query('mcu') mcu?: string, @Query('tag') tag?: string) {
    return this.service.list({ mcu, tag });
  }

  @Public()
  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.service.detail(slug);
  }

  @Public()
  @Post(':slug/context')
  context(@Param('slug') slug: string) {
    return this.service.buildAgentContext(slug);
  }
}
