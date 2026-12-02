import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AgentTokenController } from './agent-token.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AgentTokenController],
})
export class AgentTokenModule {}
