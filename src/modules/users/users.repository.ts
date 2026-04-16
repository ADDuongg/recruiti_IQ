import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';

export type UserLean = {
  _id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  companyId?: string;
};

export type UserAuthLean = UserLean & { password: string };

type CreateUserArgs = {
  name: string;
  email: string;
  password: string;
};

@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async findByEmail(email: string): Promise<UserLean | null> {
    const u = await this.userRepo.findOne({
      where: { email: email.toLowerCase() },
    });
    return u ? this.toLean(u) : null;
  }

  async findByEmailForAuth(email: string): Promise<UserAuthLean | null> {
    const u = await this.userRepo.findOne({
      where: { email: email.toLowerCase() },
    });
    if (!u) return null;
    return { ...this.toLean(u), password: u.password };
  }

  async findById(id: string): Promise<UserLean | null> {
    const u = await this.userRepo.findOne({ where: { id } });
    return u ? this.toLean(u) : null;
  }

  async createUser(args: CreateUserArgs): Promise<UserLean> {
    const inserted = await this.userRepo.save(
      this.userRepo.create({
        name: args.name,
        email: args.email.toLowerCase(),
        password: args.password,
      }),
    );
    return this.toLean(inserted);
  }

  private toLean(u: User): UserLean {
    return {
      _id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      companyId: u.companyId ?? undefined,
    };
  }
}
