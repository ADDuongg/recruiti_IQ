import { SetMetadata } from '@nestjs/common';

const IS_PUBLIC_KEY = 'isPublic';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export default IS_PUBLIC_KEY;
