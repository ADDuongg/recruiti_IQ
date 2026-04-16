import { HttpStatus, Injectable } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { AppError } from '../errors/app-error';
import ERROR_KEYS from '../errors/error-keys';
import { EnvService } from '../../config/env/env.service';

export type CloudinaryUploadResult = {
  publicId: string;
  url: string;
  bytes: number;
  format: string;
  resourceType: string;
};

@Injectable()
export class CloudinaryService {
  private isConfigured = false;

  constructor(private readonly env: EnvService) {}

  async uploadRawFile(args: {
    buffer: Buffer;
    originalFileName: string;
    folder?: string;
  }): Promise<CloudinaryUploadResult> {
    this.ensureConfigured();

    const folderResolved = (args.folder ?? this.env.cloudinaryFolder)?.trim();
    const publicIdBase = this.safePublicIdBase(args.originalFileName);

    const uploadOpts: {
      resource_type: 'raw';
      public_id: string;
      overwrite: false;
      use_filename: false;
      folder?: string;
    } = {
      resource_type: 'raw',
      public_id: publicIdBase,
      overwrite: false,
      use_filename: false,
    };
    if (folderResolved) {
      uploadOpts.folder = folderResolved;
    }

    return new Promise<CloudinaryUploadResult>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        uploadOpts,
        (err, result) => {
          if (err || !result) {
            reject(
              err instanceof Error
                ? err
                : new Error('cloudinary_upload_failed'),
            );
            return;
          }

          resolve({
            publicId: result.public_id,
            url: result.secure_url,
            bytes: result.bytes,
            format: result.format,
            resourceType: result.resource_type,
          });
        },
      );

      uploadStream.end(args.buffer);
    });
  }

  private ensureConfigured(): void {
    if (this.isConfigured) return;

    if (
      !this.env.cloudinaryCloudName ||
      !this.env.cloudinaryApiKey ||
      !this.env.cloudinaryApiSecret
    ) {
      throw new AppError({
        key: ERROR_KEYS.required,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      });
    }

    cloudinary.config({
      cloud_name: this.env.cloudinaryCloudName,
      api_key: this.env.cloudinaryApiKey,
      api_secret: this.env.cloudinaryApiSecret,
      secure: true,
    });

    this.isConfigured = true;
  }

  private safePublicIdBase(originalFileName: string): string {
    const base = originalFileName
      .trim()
      .toLowerCase()
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    return base || `resume-${Date.now()}`;
  }
}
