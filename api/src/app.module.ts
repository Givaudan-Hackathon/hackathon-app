import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { HealthService } from './health/health.service.js';
import { QuestionsModule } from './questions/questions.module.js';
import { ConversationModule } from './conversation/conversation.module.js';

@Module({
  imports: [DatabaseModule, ConversationModule],
  controllers: [AppController, HealthController],
  providers: [AppService, HealthService],
})
export class CoreModule {}

@Module({ imports: [CoreModule, QuestionsModule] })
export class AppModule {}
