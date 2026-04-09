import { IsString, Length } from 'class-validator';

export class AuthDto {
  @IsString()
  @Length(3, 40)
  username!: string;

  @IsString()
  @Length(6, 100)
  password!: string;
}
