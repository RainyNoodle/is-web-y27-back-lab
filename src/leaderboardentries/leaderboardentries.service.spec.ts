import { Test, TestingModule } from '@nestjs/testing';
import { LeaderboardentriesService } from './leaderboardentries.service';

describe('LeaderboardentriesService', () => {
  let service: LeaderboardentriesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [LeaderboardentriesService],
    }).compile();

    service = module.get<LeaderboardentriesService>(LeaderboardentriesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
