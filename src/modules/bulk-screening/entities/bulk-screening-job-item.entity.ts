import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type BulkScreeningJobItemStatus =
  | 'queued'
  | 'uploaded'
  | 'parsed'
  | 'scored'
  | 'failed';

@Entity('bulk_screening_job_items')
@Index(['bulkJobId'])
export class BulkScreeningJobItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  bulkJobId: string;

  @Column({ type: 'uuid', nullable: true })
  resumeId: string | null;

  @Column({ type: 'varchar', length: 255 })
  originalFileName: string;

  /** local-file://... path for worker to read buffer */
  @Column({ type: 'text' })
  fileUrl: string;

  @Column({ type: 'varchar', length: 16, default: 'queued' })
  status: BulkScreeningJobItemStatus;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ type: 'jsonb', nullable: true })
  meta: Record<string, unknown> | null;

  @CreateDateColumn()
  createdAt: Date;
}
