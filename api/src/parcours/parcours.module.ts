import { Module } from '@nestjs/common';
import { ParcoursController } from './parcours.controller.js';
import { ParcoursCacheService } from './parcours-cache.service.js';
import { ParcoursService } from './parcours.service.js';

@Module({
  controllers: [ParcoursController],
  providers: [ParcoursCacheService, ParcoursService],
})
export class ParcoursModule {}
