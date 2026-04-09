import { Test, TestingModule } from '@nestjs/testing';
import { GamemovesService } from './gamemoves.service';

describe('GamemovesService', () => {
  let service: GamemovesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [GamemovesService],
    }).compile();

    service = module.get<GamemovesService>(GamemovesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
