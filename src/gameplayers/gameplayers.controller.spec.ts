import { Test, TestingModule } from '@nestjs/testing';
import { GameplayersController } from './gameplayers.controller';
import { GameplayersService } from './gameplayers.service';

describe('GameplayersController', () => {
  let controller: GameplayersController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [GameplayersController],
      providers: [GameplayersService],
    }).compile();

    controller = module.get<GameplayersController>(GameplayersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
