# Conversaciones vinculadas del diseñador

El panel **Asistente de la conversación** guarda una solicitud con la revisión, el motor y la selección del diseñador. El companion entrega la solicitud a la conversación local elegida. El identificador público del vínculo aparece en el panel. Si el vínculo caduca mientras escribes, el panel conserva el borrador y te pide seleccionar la conversación antes de enviarlo. El identificador de sesión del proveedor reside en el registro privado del Mac.

## Emparejar un vínculo existente

Abre **Sesión** en el proyecto y pulsa **Generar código**. Caduca en cinco minutos y se consume una vez. Ejecuta el comando desde la raíz de Video Wizard y pega el código cuando la terminal lo pida. `$B` representa el ID público de un vínculo local existente, `$PROVEEDOR` vale `codex` o `claude`, y `$O` es el origen que aparece en el comando de conexión del navegador. Para el estudio local habitual es `http://app.video-wizard.localhost:3000`.

```sh
node scripts/local-studio.mjs companion connect "$PROVEEDOR" --binding-id "$B" --origin "$O"
```

Si el vínculo está en un directorio anterior con `bindings/`, ejecuta primero `node scripts/local-studio.mjs companion migrate --binding-id "$B" --legacy-dir "$OLD"`. La migración comprueba el checkout y conserva el ID, el destino y la evidencia de Claude. Se puede repetir. La ubicación privada nueva es `.studio/companion`. Puedes elegir otra con `--config-dir` o `STUDIO_COMPANION_DIR`. Usa la misma ubicación en los comandos posteriores. Elige un directorio separado del montaje indicado por `STUDIO_DATA_DIR` en la configuración de la web. La comprobación resuelve los enlaces simbólicos y exige que ambos árboles sean independientes. El montaje de medios del renderer y las credenciales de servicios quedan fuera de ese directorio.

Cada invocación de `dispatch` reclama una solicitud creada para ese proyecto y vínculo. Puedes especificar `--request-id "$R"` para una solicitud concreta. El recibo muestra si la conversación está en cola, en espera o si el transporte perdió la confirmación. Ante una entrega incierta, comprueba la conversación y el recibo. El companion mantiene el intento original para recibir su callback.

## Acciones en la conversación

La persona que tiene acceso al registro privado del usuario del Mac puede ejecutar el cliente. Esto acredita autorización local. La identidad criptográfica del runtime del modelo queda sin verificar. La web conserva hashes de capacidades separadas de pairing, despacho e intento. El secreto de intento se transmite exclusivamente al origen local configurado mediante la cabecera de autorización. La cuenta humana sigue usando Better Auth. Un vínculo dura treinta días, el intento veinticuatro horas. Emparejar de nuevo revoca los intentos anteriores del mismo vínculo. El propietario también puede revocarlo mediante `DELETE /api/studio/projects/:id/pairing?bindingId=…`.

```sh
node scripts/local-studio.mjs companion action "$R" read
node scripts/local-studio.mjs companion action "$R" proposal --file "$ENTREGA"
node scripts/local-studio.mjs companion action "$R" feedback --approved --file "$CAMBIO"
node scripts/local-studio.mjs companion action "$R" status --file "$ESTADO"
```

Los archivos JSON de entrada deben ser privados. `read` obtiene la revisión actual mientras el intento está abierto. Al completarse, cancelarse o fallar el intento, se cierran las lecturas del proyecto y de la fuente de Shorts. `feedback` recibe `{baseRevision,text}` y modifica el texto seleccionado. Si el editor cambió, la API devuelve 409. Una repetición idéntica recupera la revisión exacta de la acción, incluso cuando el head ya avanzó.

`proposal` admite el contrato R3 con el request, la revisión y el motor del recibo. El diseñador conserva los diagnósticos de una propuesta inválida. El propietario puede previsualizar la propuesta, aplicarla y guardar la versión en biblioteca desde **Revisar propuestas**. Cada decisión es explícita. El callback admite, por ejemplo, `{"status":"completed"}` después de entregar el resultado. Una nota breve puede acompañar `waiting`, `failed` o `delivery-unknown`. Evita incluir credenciales o enlaces privados en las notas.

En Shorts, selecciona el proyecto con la conversación vinculada. La acción `source` devuelve la fuente medida y los subtítulos disponibles para ese pedido. `ranges --file "$RANGOS"` recibe una lista de intervalos `{startMs,endMs}`. **Revisar fragmentos** lleva estos intervalos a la edición normal de Shorts. La creación de proyectos sigue requiriendo la acción de la persona.

## Una toma de voz

En una importación con narración maestra, usa **Activar tomas de escena** antes de seleccionar la capa de audio de la escena. La operación conserva el archivo maestro, las tomas importadas, el historial, la música y los tiempos de subtítulos. El inventario D6 describe el origen; la capa de audio de la revisión describe la toma que se reproduce.

Vincula una capa de subtítulos al audio elegido antes de pedir voz. El diseñador comprueba ese vínculo en la revisión que se usará para la toma. Confirma en el chat el texto, perfil y dirección. Comprueba que el conector esté disponible en esa sesión. Registra el inicio antes de invocarlo. Si la generación pudiera haberse ejecutado y se pierde la respuesta, conserva la incertidumbre y recupera el archivo o la evidencia del proveedor.

```sh
node scripts/local-studio.mjs companion action "$R" begin-voice --approved
node scripts/local-studio.mjs companion action "$R" upload --file "$AUDIO"
node scripts/local-studio.mjs companion action "$R" audio --approved --file "$ALINEACION"
node scripts/local-studio.mjs companion action "$R" status --file "$ESTADO"
```

El archivo de alineación contiene `baseRevision`, `sceneId`, `audioLayerId`, el `assetId` medido, `provider` (ElevenLabs o upload), `spokenText`, `captionSource` (provider-alignment o transcription) y `captions`. Cada cue incluye `id,text,startMs,endMs` relativos a la toma. Las palabras opcionales tienen tiempos relativos al inicio del cue. Guarda el audio y la alineación en archivos privados. La sustitución usa D3 y conserva la duración manual de las escenas. Si aparece un conflicto después de importar el archivo, el asset medido permanece disponible. La carga humana de un audio arbitrario deja el texto hablado sin acreditar.

Claude comunica su propio diagnóstico de CLI, OAuth y MCP. La aceptación en vivo de esta instalación quedó pendiente por `oauth_org_not_allowed`. La sesión Codex y el conector de voz se verifican por separado.

## Aceptación técnica aislada en macOS

`node scripts/local-studio.mjs companion acceptance start` crea una copia de producción de Next en un directorio privado temporal, puertos de loopback independientes, una cuenta técnica, PostgreSQL con una base `_test`, un renderer local y un proyecto con una escena de ocho segundos. Requiere las imágenes locales `postgres:16-alpine` y `video-wizard-r2-review:local`, Chrome y ffmpeg. El comando imprime el directorio de evidencia. El proyecto, sus recursos y los recibos persisten después del retorno.

Usa `acceptance info "$S"` para conocer el origen y proyecto, `acceptance pair-intent "$S"` para escribir el permiso privado y `acceptance editor-request "$S" "$JSON"` para registrar una solicitud desde la selección del diseñador. El JSON contiene `kind,bindingId,message,selection.layerId`. La escena técnica contiene las capas `titular` y `voz`. `acceptance receipts "$S"`, `acceptance head "$S"` y `acceptance screen "$S" live` permiten verificar el resultado. `acceptance review "$S" "$PROPUESTA"` reproduce, aplica y lista la versión en la cuenta técnica. `acceptance reuse "$S" "$PROPUESTA"` inserta esa versión en otro proyecto técnico mediante el selector de biblioteca. El recorrido controlado usa una copia del proyecto y un transporte de prueba. Los archivos de la toma y la evidencia permanecen privados en `$S`.

## Local MCP server

The [Video Wizard MCP integration](https://github.com/elfrontend-org/video-wizard/issues/42)
lets Codex and Claude Code read Studio context and stage creative proposals
for one active companion request.
Pair and dispatch as described above, then use the dispatched request UUID in
your client's stdio server configuration. Run the MCP server from the same
checkout as the companion so it can locate the saved grant.

```json
{
  "mcpServers": {
    "video-wizard": {
      "command": "pnpm",
      "args": [
        "--dir",
        "/absolute/path/to/video-wizard",
        "--filter",
        "@workspace/companion",
        "exec",
        "node",
        "--import",
        "tsx",
        "src/mcp.ts",
        "--request-id",
        "<dispatched-request-uuid>"
      ]
    }
  }
}
```

If the companion uses a custom data directory, append `--config-dir` and
its absolute path. To switch requests, update the UUID and restart the
client's MCP connection.

- `studio_read_project` returns the current project context for the active request.
- `studio_read_source_ranges` returns source information and available captions for an active Shorts request.

- `studio_get_request_context` returns the dispatched brief, editor selection,
  pinned revision and renderer.

These read tools accept an empty argument object. Studio validates the companion
grant when serving project context and source ranges, and before the MCP server
returns the saved brief. The client configuration needs only the request UUID.
If a request expires, is revoked, or reaches a terminal state, dispatch a
new request before reconnecting.

### Start a creative session

Use the checkout path and dispatched request UUID in either client.

```sh
codex mcp add video-wizard -- pnpm --dir "$VIDEO_WIZARD_CHECKOUT" \
  --filter @workspace/companion exec node --import tsx src/mcp.ts --request-id "$R"

claude mcp add --transport stdio video-wizard -- pnpm --dir "$VIDEO_WIZARD_CHECKOUT" \
  --filter @workspace/companion exec node --import tsx src/mcp.ts --request-id "$R"
```

1. Brainstorm the idea and script in the linked conversation. Ask the agent to
   read the brief and project so it can work with the selected scene or layer.
2. Dispatch a storyboard request for the agreed script. The agent can call
   `studio_stage_storyboard` with project commands to set narration, add scenes
   and layers, update captions, or assign an existing scene template. For example,
   use `{"commands":[{"type":"set-narration","sceneId":"intro","text":"Start with a question."}]}`
   with a scene ID from the project.
3. Dispatch a component request to create or revise a reusable visual.
   `studio_stage_component` accepts project commands, a renderer-specific
   manifest and a map of TS/TSX source files. Use `previous` with the existing
   component's ID and version when proposing an update. The
   [component contract and examples](../packages/video-project/src/component-contract.ts)
   show the structure for each renderer.
4. Preview the returned proposal in **Revisar propuestas** in Designer. Apply
   it when ready and use the existing library review flow to save an approved
   reusable component. Dispatch a fresh request from the resulting revision
   for the next change and reconnect the MCP server with its UUID.

Proposal tools derive the renderer, request ID and base revision from the
companion grant. Studio checks that the proposal matches the request. Use
existing Studio assets and template references when assembling scenes.

## Continuar un chat creativo de Studio

En **Crear con un agente**, escribe la idea inicial, elige el motor y pulsa
**Crear y conectar**. En **Sesión**, elige Codex o Claude Code y copia el
comando de conexión en una terminal abierta desde el checkout de Video Wizard.
Genera el código en el navegador y pégalo cuando la terminal lo pida. Para
Codex, indica después el ID de la conversación. En Claude Code,
**Continuar una conversación existente** añade `--resume-session` al
comando. Pega el ID en la terminal. El companion envía un turno de
verificación y comprueba que Claude confirmó ese mismo ID al iniciar y al
responder. También puedes elegir **Abrir una conversación nueva**. Para
reutilizar un vínculo local ya creado, usa el comando de **Emparejar un
vínculo existente**.

Si el navegador y la CLI están en otro equipo, abre **Estoy en otro equipo**
y ejecuta primero el túnel que aparece allí. Deja abierta la terminal del
companion. Cuando se vincula la primera sesión, el proyecto le entrega la
idea inicial guardada. Puedes seguir la entrega desde el chat del proyecto
y enviar los mensajes siguientes con **Enviar**. Video Wizard muestra las
respuestas que devuelve la sesión con la autenticación de tu CLI.

Usa el comando de despacho que aparece en el recibo para enviar un mensaje
pendiente. Para despachar automáticamente los mensajes del proyecto, ejecuta
en el equipo donde tienes la sesión:

```sh
node scripts/local-studio.mjs companion watch --binding-id "$B" --project-id "$P"
```

Si usas un directorio de configuración personalizado, añade `--config-dir`
con el mismo valor usado al emparejar. Para MCP, conecta el servidor stdio
con el UUID del recibo según **Start a creative session**. Envía la respuesta
al chat antes de marcar la solicitud como completada. Puedes pedir
propuestas de composición y recursos mediante las herramientas disponibles
en la sesión. Revisa las propuestas y guarda las composiciones reutilizables
desde **Copias y plantillas → Guardar como plantilla**.

| Operación                         | MCP                                                  | CLI del companion                      |
| --------------------------------- | ---------------------------------------------------- | -------------------------------------- |
| Leer el hilo del Studio           | `studio_read_creative_chat`                          | `creative-history`                     |
| Devolver un guion o una respuesta | `studio_reply_creative_chat`                         | `creative-reply --file RESPUESTA.json` |
| Registrar un recurso local        | `studio_upload_creative_asset`                       | `creative-upload --file ARCHIVO`       |
| Proponer cambios de composición   | `studio_stage_storyboard` o `studio_stage_component` | `proposal --file PROPUESTA.json`       |

Las acciones CLI se ejecutan con
`node scripts/local-studio.mjs companion action "$R" ACCIÓN`.
El archivo privado de respuesta contiene `{"id":"UUID","message":"texto"}`.
Reutiliza el mismo UUID al reintentar el envío. En MCP, coloca el recurso
elegido en `creative-uploads/<request-id>/` dentro del directorio privado
del companion y pasa solo `filename`. Los recursos cargados aparecen en la
biblioteca y se pueden colocar usando el ID devuelto. El límite por carga
creativa es 50 MiB.
