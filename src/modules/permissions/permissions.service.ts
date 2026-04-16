import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Permission } from './entities/permission.entity';

@Injectable()
export class PermissionsService {
  constructor(
    @InjectRepository(Permission)
    private readonly permissions: Repository<Permission>,
  ) {}

  async listGrouped(): Promise<
    {
      module: string;
      permissions: { id: string; code: string; name: string }[];
    }[]
  > {
    const rows = await this.permissions.find({
      order: { module: 'ASC', code: 'ASC' },
    });
    const byModule = new Map<
      string,
      { id: string; code: string; name: string }[]
    >();
    for (const p of rows) {
      const list = byModule.get(p.module) ?? [];
      list.push({ id: p.id, code: p.code, name: p.name });
      byModule.set(p.module, list);
    }
    return Array.from(byModule.entries()).map(([module, permissions]) => ({
      module,
      permissions,
    }));
  }
}
