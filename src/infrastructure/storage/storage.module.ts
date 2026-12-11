import { Global, Module } from '@nestjs/common';
import { FileHashService } from './file-hash.service';
import { FileSignatureValidator } from './file-signature.validator';
import { MinioStorageAdapter } from './minio-storage.adapter';
import { STORAGE_ADAPTER } from './storage.interface';

@Global()
@Module({
  providers: [
    {
      provide: STORAGE_ADAPTER,
      useClass: MinioStorageAdapter,
    },
    FileHashService,
    FileSignatureValidator,
  ],
  exports: [STORAGE_ADAPTER, FileHashService, FileSignatureValidator],
})
export class StorageModule {}
