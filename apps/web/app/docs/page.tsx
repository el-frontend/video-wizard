import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  BookOpen,
  CircleHelp,
  Clapperboard,
  Download,
  Github,
  Plug,
  Rocket,
  Terminal,
  Video,
} from 'lucide-react';

import { CopyCommand } from './copy-command';
import styles from './documentation.module.css';

export const metadata: Metadata = {
  title: 'Documentación · Video Wizard',
  description:
    'Aprende a usar Studio, automatizar clips con el CLI y conectar Codex o Claude Code mediante MCP.',
};

const source = 'https://github.com/elfrontend-org/video-wizard';
const guide = source + '/blob/main/docs/';

const sections = {
  'primeros-pasos': { id: 'primeros-pasos', title: 'Primeros pasos', icon: Rocket },
  studio: { id: 'studio', title: 'Usar Studio', icon: Clapperboard },
  cli: { id: 'cli', title: 'CLI y carpeta vigilada', icon: Terminal },
  mcp: { id: 'mcp', title: 'MCP y agentes', icon: Plug },
  skills: { id: 'skills', title: 'Skills de Video Wizard', icon: BookOpen },
  instalacion: { id: 'instalacion', title: 'Instalación local', icon: Download },
  diagnostico: { id: 'diagnostico', title: 'Solución de problemas', icon: CircleHelp },
} as const;

const entryPoints = [
  {
    id: 'studio',
    title: 'Studio',
    icon: Clapperboard,
    text: 'Edita escenas, subtítulos y clips en el navegador.',
  },
  {
    id: 'cli',
    title: 'Línea de comandos',
    icon: Terminal,
    text: 'Exporta un video o automatiza una carpeta.',
  },
  {
    id: 'mcp',
    title: 'Codex y Claude Code',
    icon: Plug,
    text: 'Trabaja con un agente sobre un proyecto de Studio.',
  },
] as const;

const tools = [
  {
    href: '/shorts',
    title: 'Shorts',
    text: 'Carga un video o pega una URL de YouTube. Selecciona rangos de la fuente y crea un proyecto editable por fragmento. Puedes transcribir antes de recortar.',
  },
  {
    href: '/subtitle-generator',
    title: 'Generador de subtítulos',
    text: 'Transcribe un archivo o un video de YouTube, corrige el texto y los tiempos, y elige una plantilla. Descarga SRT, VTT o un video con subtítulos.',
  },
  {
    href: '/video-wizard',
    title: 'Análisis de video',
    text: 'Detecta momentos destacados a partir de un video transcrito y prepara clips. El análisis usa una clave de OpenAI configurada en el servidor.',
  },
  {
    href: '/content-intelligence',
    title: 'Inteligencia de contenido',
    text: 'Pega una transcripción para encontrar ideas, ganchos y fragmentos con potencial. Esta herramienta también requiere una clave de OpenAI.',
  },
  {
    href: '/library',
    title: 'Biblioteca',
    text: 'Explora recursos, plantillas, componentes, estilos y marcas. Los proyectos guardan las versiones seleccionadas para que puedas reutilizarlas.',
  },
  {
    href: '/jobs',
    title: 'Actividad',
    text: 'Consulta el estado de transcripciones y exportaciones, revisa errores y recupera los resultados disponibles.',
  },
] as const;

const mcpTools = [
  [
    'studio_get_request_context',
    'Lee el encargo, la selección del editor, el motor y la revisión asociada.',
  ],
  ['studio_read_project', 'Consulta el contexto del proyecto y sus escenas y capas.'],
  [
    'studio_read_source_ranges',
    'Consulta la fuente, su duración medida y los subtítulos disponibles para una solicitud de Shorts.',
  ],
  [
    'studio_stage_storyboard',
    'Propone escenas, narración y cambios mediante comandos de proyecto.',
  ],
  [
    'studio_stage_component',
    'Propone un componente compatible con el motor y su colocación en la composición.',
  ],
] as const;

const productSkills = [
  ['studio', 'Crear un short, ajustar subtítulos y exportar desde el Diseñador.'],
  ['cli', 'Exportar por ruta o URL, vigilar una carpeta y reanudar trabajos.'],
  ['mcp', 'Leer el contexto de una solicitud vinculada o preparar una propuesta.'],
] as const;

function CodeExample({ label, lines }: { label: string; lines: string[] }) {
  const command = lines.join('\n');
  return (
    <figure className={styles.codeExample}>
      <figcaption>
        <span>{label}</span>
        <CopyCommand command={command} label={label} />
      </figcaption>
      <pre role="region" aria-label={label} tabIndex={0}>
        <code>{command}</code>
      </pre>
    </figure>
  );
}

function GuideSection({
  section: { id, title, icon: Icon },
  children,
}: {
  section: (typeof sections)[keyof typeof sections];
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={id + '-title'} className={styles.section}>
      <h2 id={id + '-title'}>
        <Icon aria-hidden="true" size={23} />
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function DocumentationPage() {
  return (
    <div className={styles.page} id="inicio">
      <a className={styles.skip} href="#contenido">
        Saltar al contenido
      </a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} href="/">
            <Video aria-hidden="true" size={21} />
            Video Wizard
          </Link>
          <nav className={styles.headerLinks} aria-label="Enlaces principales">
            <a href={source} className={styles.repository}>
              <Github aria-hidden="true" size={17} />
              GitHub
            </a>
            <Link className={styles.openStudio} href="/">
              Abrir Studio <ArrowRight aria-hidden="true" size={16} />
            </Link>
          </nav>
        </div>
      </header>

      <div className={styles.layout}>
        <nav className={styles.index} aria-label="Índice de la documentación">
          <p>
            <BookOpen aria-hidden="true" size={16} /> En esta guía
          </p>
          <ul>
            {Object.values(sections).map(({ id, title }) => (
              <li key={id}>
                <a href={'#' + id}>{title}</a>
              </li>
            ))}
          </ul>
        </nav>

        <main id="contenido" className={styles.main} tabIndex={-1}>
          <div className={styles.intro}>
            <h1>Documentación</h1>
            <p>
              De tu primer proyecto al MP4 final. Aprende a editar en Studio, automatizar clips
              desde la terminal y conectar un agente a tu proyecto.
            </p>
            <ul className={styles.entryPoints}>
              {entryPoints.map(({ id, title, icon: Icon, text }) => (
                <li key={id}>
                  <a href={'#' + id}>
                    <Icon className={styles.entryIcon} aria-hidden="true" size={21} />
                    <strong>{title}</strong>
                    <span>{text}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <GuideSection section={sections['primeros-pasos']}>
            <p>
              Si ya tienes una instancia de Video Wizard, puedes crear y exportar tu primer clip
              desde el navegador. Para ejecutar los servicios en tu equipo, ve a{' '}
              <a href="#instalacion">Instalación local</a>.
            </p>
            <ol className={styles.steps}>
              <li>
                <strong>Entra en tu espacio de trabajo.</strong>{' '}
                <Link href="/signin">Inicia sesión</Link> o{' '}
                <Link href="/signup">crea una cuenta</Link>. Tus proyectos, archivos y trabajos
                quedan asociados a esa cuenta.
              </li>
              <li>
                <strong>Prepara un fragmento.</strong> Abre <Link href="/shorts">Shorts</Link>,
                selecciona un video y marca un rango. Elige el formato y crea el proyecto. También
                puedes empezar desde <Link href="/templates">Plantillas</Link> o{' '}
                <Link href="/projects#new-project">Nuevo proyecto</Link>.
              </li>
              <li>
                <strong>Edita y exporta.</strong> Abre el proyecto en el Diseñador. Revisa la vista
                previa y ajusta las capas. Pulsa <strong>Guardar y exportar</strong> si hiciste
                cambios, o <strong>Exportar revisión guardada</strong> si ya está guardada. Descarga
                el MP4 cuando termine el trabajo.
              </li>
            </ol>
          </GuideSection>

          <GuideSection section={sections['studio']}>
            <h3>Proyectos y Diseñador</h3>
            <p>
              Elige Remotion o HyperFrames al crear el proyecto. En el Diseñador puedes editar
              escenas, guion, capas de video y audio, componentes y subtítulos. Selecciona una capa
              para modificar sus propiedades, revisa la vista previa y guarda la revisión.
            </p>
            <p>
              <strong>Exportar revisión guardada</strong> encola esa versión para el worker, incluso
              si sigues editando. Puedes recuperar el MP4 desde el panel de exportaciones o
              consultar el trabajo en <Link href="/jobs">Actividad</Link>.
            </p>
            <h3>Herramientas del espacio de trabajo</h3>
            <dl className={styles.referenceList}>
              {tools.map(({ href, title, text }) => (
                <div key={href}>
                  <dt>
                    <Link href={href}>{title}</Link>
                  </dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </GuideSection>

          <GuideSection section={sections['cli']}>
            <p>
              Ejecuta el CLI desde la raíz del repositorio con las dependencias instaladas.
              Necesitas Studio, PostgreSQL, el worker y el renderer en ejecución. Para transcribir,
              inicia también el motor de procesamiento con Whisper local.
            </p>
            <h3>Autoriza tu terminal</h3>
            <p>
              Abre el enlace impreso en el navegador que ya tiene tu cuenta, comprueba el código y
              pulsa <strong>Autorizar CLI</strong>. La sesión del CLI se guarda por origen. Para una
              instancia con otro host, define <code>origin</code> en <code>defaults.json</code> y
              pasa <code>--config ./defaults.json</code> al iniciar sesión y al exportar.
            </p>
            <CodeExample label="Inicio de sesión del CLI" lines={['pnpm clip login']} />
            <h3>Importa por URL o ruta local</h3>
            <p>
              Studio admite URLs de YouTube y enlaces HTTPS finales de orígenes registrados en{' '}
              <code>STUDIO_CLI_VIDEO_ORIGINS</code>. Para rutas locales, configura{' '}
              <code>STUDIO_CLI_IMPORT_DIR</code> en el servidor, crea un subdirectorio con el
              identificador de cuenta que imprime el login y coloca ahí el video. Monta esa carpeta
              en la misma ruta canónica si Studio usa contenedores.
            </p>
            <CodeExample
              label="Ejemplos de recorte por URL y vigilancia local"
              lines={[
                'pnpm clip clip --input "/media/incoming/$ACCOUNT_ID/source.mp4" --output ./clips',
                "pnpm clip clip --input 'https://media.example.com/video.mp4' --output ./clips",
                'pnpm clip watch --input "/media/incoming/$ACCOUNT_ID" --output ./clips',
              ]}
            />
            <p>
              <code>watch</code> espera a que cada archivo esté estable. Usa una extensión temporal
              mientras lo copias si la transferencia puede pausarse. Para controlar el corte, pasa{' '}
              <code>--ranges ./ranges.json</code> con un arreglo de intervalos.
            </p>
            <CodeExample
              label="Rangos en milisegundos"
              lines={['[{ "startMs": 12000, "endMs": 42000 }]']}
            />
            <p>
              Los rangos pueden venir de un agente que haya consultado la fuente con MCP. Si omites
              los rangos, el CLI genera clips consecutivos desde el inicio según <code>clipMs</code>{' '}
              y <code>maxClips</code>. Repite el comando con la misma entrada, salida y
              configuración para reanudar el trabajo.
            </p>
            <a href={guide + 'clip-cli.md'}>Referencia completa del CLI</a>
          </GuideSection>

          <GuideSection section={sections['mcp']}>
            <p>
              El MCP local permite que Codex o Claude Code lean el brief y propongan cambios para
              una solicitud activa. Studio conserva la revisión, el motor y el proyecto asociados.
              Tú previsualizas y aplicas las propuestas en el Diseñador.
            </p>
            <ol className={styles.steps}>
              <li>
                <strong>Registra una conversación.</strong> Con Codex, usa{' '}
                <code>pnpm companion bind codex --session-file RUTA</code> y un JSON privado con{' '}
                <code>codexThreadId</code> y <code>workspace</code>. Cuando la CLI autenticada de
                Claude permita ejecución local, <code>pnpm companion bind claude</code> crea una
                sesión gestionada.
              </li>
              <li>
                <strong>Vincúlala al proyecto.</strong> En el Diseñador, abre{' '}
                <strong>Vincular una conversación</strong>, descarga el permiso y empareja el
                vínculo con el origen local del editor. Crea una solicitud de Storyboard o
                Componente en <strong>Asistente de la conversación</strong> y despáchala con el
                companion.
              </li>
              <li>
                <strong>Conecta el MCP.</strong> Establece <code>VIDEO_WIZARD_CHECKOUT</code> a la
                ruta absoluta del repositorio y <code>R</code> al UUID de la solicitud despachada.
                Usa el mismo checkout y directorio privado del companion.
              </li>
            </ol>
            <p>
              Usa el identificador del vínculo en <code>B</code>, el del proyecto en <code>P</code>,
              el origen canónico del editor en <code>O</code> y la ruta del permiso descargado en{' '}
              <code>PERMISO</code>.
            </p>
            <CodeExample
              label="Emparejar y despachar la solicitud"
              lines={[
                'chmod 600 "$PERMISO"',
                'pnpm companion pair --binding-id "$B" --origin "$O" --file "$PERMISO"',
                'pnpm companion dispatch --binding-id "$B" --project-id "$P"',
              ]}
            />
            <CodeExample
              label="Configurar MCP en Codex"
              lines={[
                'codex mcp add video-wizard -- pnpm --dir "$VIDEO_WIZARD_CHECKOUT" ' + '\\',
                '  --filter @workspace/companion exec node --import tsx src/mcp.ts --request-id "$R"',
              ]}
            />
            <CodeExample
              label="Configurar MCP en Claude Code"
              lines={[
                'claude mcp add --transport stdio video-wizard -- pnpm --dir "$VIDEO_WIZARD_CHECKOUT" ' +
                  '\\',
                '  --filter @workspace/companion exec node --import tsx src/mcp.ts --request-id "$R"',
              ]}
            />
            <h3>Herramientas disponibles</h3>
            <dl className={styles.referenceList}>
              {mcpTools.map(([name, text]) => (
                <div key={name}>
                  <dt>
                    <code>{name}</code>
                  </dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <p>
              Abre <strong>Revisar propuestas</strong> para previsualizar y aplicar el resultado.
              Puedes guardar un componente aprobado en la Biblioteca. Al cambiar de solicitud,
              actualiza el UUID y vuelve a conectar el cliente MCP.
            </p>
            <a href={guide + 'companion.md'}>Comandos de emparejamiento y guía del companion</a>
          </GuideSection>

          <GuideSection section={sections.skills}>
            <p>
              Las skills son instrucciones del repositorio para seguir flujos de Video Wizard. Abre
              Codex o Claude Code desde la raíz del checkout. Codex las descubre en{' '}
              <code>.agents/skills</code> y Claude Code en <code>.claude/skills</code>. Ambos
              apuntan a las definiciones compartidas de <code>skills/</code>.
            </p>
            <dl className={styles.referenceList}>
              {productSkills.map(([name, purpose]) => (
                <div key={name}>
                  <dt>
                    <code>video-wizard-{name}</code>
                  </dt>
                  <dd>
                    {purpose} En Codex usa <code>$video-wizard-{name}</code>. En Claude Code usa{' '}
                    <code>/video-wizard-{name}</code>.
                  </dd>
                </div>
              ))}
            </dl>
            <h3>Combina Studio, MCP y CLI</h3>
            <ol className={styles.steps}>
              <li>
                Abre la fuente en Shorts y despacha una solicitud vinculada a tu conversación.
              </li>
              <li>
                Usa la skill MCP para que el agente lea la fuente y prepare <code>ranges.json</code>{' '}
                con los cortes en milisegundos.
              </li>
              <li>
                Usa la skill CLI para exportar el mismo video con{' '}
                <code>--ranges ./ranges.json</code>. Puedes abrir los proyectos resultantes en
                Studio para editarlos.
              </li>
            </ol>
            <p>
              Cada flujo conserva su propio acceso. Studio usa tu sesión del navegador, el CLI se
              autoriza con <code>pnpm clip login</code> y el MCP requiere una solicitud activa del
              companion.
            </p>
            <h3>Añade una skill al repositorio</h3>
            <p>
              Crea <code>skills/nombre-de-la-skill/SKILL.md</code> con los campos YAML{' '}
              <code>name</code> y <code>description</code>. Describe cuándo usarla y qué comprobar
              antes de dar el flujo por completado. Desde la raíz, crea el enlace de Codex. Claude
              Code usa el enlace existente de <code>.claude/skills</code>.
            </p>
            <CodeExample
              label="Registrar una skill del repositorio en Codex"
              lines={['ln -s ../../skills/nombre-de-la-skill .agents/skills/nombre-de-la-skill']}
            />
          </GuideSection>

          <GuideSection section={sections['instalacion']}>
            <p>
              Para una instalación nueva, usa Docker Compose v2 y ejecuta los comandos desde la raíz
              del repositorio. Prepara <code>.env.docker</code> a partir de{' '}
              <code>.env.docker.example</code>. Configura PostgreSQL, los orígenes del editor y de
              la vista previa, y dos secretos independientes para Better Auth y el renderer.
            </p>
            <CodeExample
              label="Construir, migrar e iniciar Studio"
              lines={[
                'docker compose --env-file .env.docker build',
                'docker compose --env-file .env.docker up -d --wait postgres',
                'docker compose --env-file .env.docker run --rm migrate',
                'sh scripts/compose-seed.sh',
                'docker compose --env-file .env.docker up -d',
              ]}
            />
            <p>
              Abre <code>http://app.video-wizard.localhost:3000</code>. Si el seed generó la
              contraseña de <code>demo@video-wizard.local</code>, búscala en el archivo privado{' '}
              <code>.studio/bootstrap-user.json</code>. Para usar el CLI o el MCP desde el host,
              instala Node y pnpm, y ejecuta <code>pnpm install --frozen-lockfile</code>.
            </p>
            <p>
              Whisper local requiere que el procesador disponga del modelo base. Reserva la clave de
              OpenAI para las herramientas que llaman al proveedor. En instalaciones existentes,
              sigue la guía de migración y respaldo antes de actualizar.
            </p>
            <ul className={styles.inlineLinks}>
              <li>
                <a href={guide + 'DOCKER_SETUP.md'}>Instalación con Docker</a>
              </li>
              <li>
                <a href={guide + 'authentication.md'}>Configuración, migraciones y servicios</a>
              </li>
            </ul>
          </GuideSection>

          <GuideSection section={sections['diagnostico']}>
            <div className={styles.questions}>
              <details>
                <summary>El CLI devuelve HTTP 401</summary>
                <p>
                  Ejecuta <code>pnpm clip login</code> para el mismo origen y reinicia{' '}
                  <code>watch</code>. Usa los mismos directorios y configuración para recuperar el
                  estado de los trabajos previos.
                </p>
              </details>
              <details>
                <summary>Studio no encuentra mi video local</summary>
                <p>
                  Comprueba que la ruta está dentro del subdirectorio de tu cuenta en{' '}
                  <code>STUDIO_CLI_IMPORT_DIR</code> y que el servicio web puede leerla. Si usas
                  Docker, comprueba el montaje y la ruta dentro del contenedor.
                </p>
              </details>
              <details>
                <summary>Una exportación sigue pendiente</summary>
                <p>
                  Revisa <Link href="/jobs">Actividad</Link> para ver el estado o error. Si se queda
                  en cola, comprueba el worker y el renderer. Con CLI, repite el mismo comando para
                  consultar o recuperar el trabajo guardado.
                </p>
              </details>
              <details>
                <summary>El agente no puede leer el contexto</summary>
                <p>
                  Comprueba que la solicitud sigue activa, que el UUID corresponde a la solicitud
                  despachada y que el MCP usa el directorio privado del companion. Si la solicitud
                  terminó o caducó, despacha otra y actualiza la configuración.
                </p>
              </details>
            </div>
            <p>
              Si el problema continúa,{' '}
              <a href={source + '/issues'}>consulta o abre una incidencia</a> con la acción, el
              error y los pasos para reproducirlo. Evita incluir credenciales y archivos privados.
            </p>
          </GuideSection>
        </main>
      </div>

      <footer className={styles.footer}>
        <span>Video Wizard</span>
        <a href="#inicio">Volver arriba</a>
      </footer>
    </div>
  );
}
