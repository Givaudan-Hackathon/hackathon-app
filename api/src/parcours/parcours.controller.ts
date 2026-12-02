import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { ParcoursService } from './parcours.service.js';

@Controller('parcours')
export class ParcoursController {
  constructor(
    @Inject(ParcoursService)
    private readonly parcoursService: ParcoursService,
  ) {}

  @Post()
  @HttpCode(200)
  parcours(@Body() payload: unknown) {
    return this.parcoursService.recommend(payload);
  }
}
