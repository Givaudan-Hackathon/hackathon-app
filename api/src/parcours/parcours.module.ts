import { Module } from '@nestjs/common';
import { ParcoursController } from './parcours.controller.js';
import { ParcoursService } from './parcours.service.js';

@Module({
  controllers: [ParcoursController],
  providers: [ParcoursService],
})
export class ParcoursModule {}
