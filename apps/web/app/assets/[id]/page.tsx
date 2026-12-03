import { notFound } from 'next/navigation';
import { AssetDescriptorSchema } from '@workspace/video-project';
import { workspacePage } from '@/server/auth/page-policy';
import { db } from '@/server/db';
import { AssetNotFoundError, AssetService } from '@/server/services/studio/asset-service';
import { AssetDetail } from '@/features/studio-libraries/components/asset-detail';

export const metadata = { title: 'Ficha del recurso · Video Wizard' };
export default workspacePage('/assets/[id]', async (user, { params }) => {
  const { id } = await params;
  try {
    const asset = await new AssetService(db).get(user.id, id!);
    return <AssetDetail asset={AssetDescriptorSchema.strip().parse(asset)} />;
  } catch (error) {
    if (error instanceof AssetNotFoundError) notFound();
    throw error;
  }
});
