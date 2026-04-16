import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('resumes')
export class Resume {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 64 })
  candidateId: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  candidateName: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  candidateEmail: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  candidatePhone: string | null;

  @Column({ type: 'varchar', length: 64 })
  jobId: string;

  @Column({ type: 'varchar', length: 64 })
  uploadedBy: string;

  @Column()
  originalFileName: string;

  @Column()
  fileUrl: string;

  @Column()
  cloudinaryPublicId: string;

  /**
   * Public URL for end-users (prefer Cloudinary). When bulk-upload stores local files for workers,
   * this stays null unless Cloudinary is enabled and upload succeeds.
   */
  @Column({ type: 'text', nullable: true })
  publicFileUrl: string | null;

  @Column({ type: 'text', nullable: true })
  publicCloudinaryPublicId: string | null;

  @Column({ type: 'varchar', length: 8 })
  fileType: string;

  @Column({ type: 'int', default: 0 })
  fileSizeBytes: number;

  @Column({ type: 'text', nullable: true })
  rawText: string | null;

  @Column({ type: 'jsonb', nullable: true })
  parsedData: Record<string, unknown> | null;

  @Column({ type: 'text', array: true, nullable: true })
  candidateSkills: string[] | null;

  @Column({ type: 'int', nullable: true })
  experienceYears: number | null;

  @Column({ type: 'varchar', length: 16, default: 'new' })
  candidateStatus: string;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  candidateNotes: {
    id: string;
    text: string;
    createdAt: string;
    createdBy: string;
  }[];

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  parseStatus: string;

  @Column({ type: 'text', nullable: true })
  parseError: string | null;

  @Column({ type: 'int', nullable: true })
  aiScore: number | null;

  @Column({ type: 'jsonb', nullable: true })
  scoreBreakdown: Record<string, number> | null;

  @Column({ type: 'text', nullable: true })
  aiScoreSummary: string | null;

  @Column({ type: 'text', nullable: true })
  aiSummary: string | null;

  @Column({ type: 'varchar', length: 8, nullable: true })
  aiSummaryLanguage: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
