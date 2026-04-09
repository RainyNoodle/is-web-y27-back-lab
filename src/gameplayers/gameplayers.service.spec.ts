import { Test, TestingModule } from '@nestjs/testing';
import { GameplayersService } from './gameplayers.service';

describe('GameplayersService', () => {
  let service: GameplayersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [GameplayersService],
    }).compile();

    service = module.get<GameplayersService>(GameplayersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
