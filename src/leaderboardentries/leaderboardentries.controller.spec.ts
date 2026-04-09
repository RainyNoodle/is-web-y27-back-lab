import { Test, TestingModule } from '@nestjs/testing';
import { LeaderboardentriesController } from './leaderboardentries.controller';
import { LeaderboardentriesService } from './leaderboardentries.service';

describe('LeaderboardentriesController', () => {
  let controller: LeaderboardentriesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [LeaderboardentriesController],
      providers: [LeaderboardentriesService],
    }).compile();

    controller = module.get<LeaderboardentriesController>(LeaderboardentriesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
