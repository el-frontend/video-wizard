import { ProductionTools } from '@/components/cabina/production-tools';
import { workspacePage } from '@/server/auth/page-policy';

export const metadata = { title: 'Herramientas de producción · Cabina' };

export default workspacePage('/herramientas', () => (
  <section className="cb-wrap">
    <h1 className="cb-heading">Herramientas de producción</h1>
    <p className="cb-intro">Elige el punto de partida según el material que ya tienes.</p>
    <ProductionTools gallery />
  </section>
));
