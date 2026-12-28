// User-facing text. English is the fallback for unknown languages and missing keys.
const MESSAGES = {
  en: {
    find: 'Find in page', find_previous: 'Previous match', find_next: 'Next match', close: 'Close',
    new_tab: 'New tab', close_tab: 'Close tab', backup: 'Backup', backup_help: 'The file holds favorites, rules and preferences, including any tokens typed in headers or cookies. Importing replaces the current settings.',
    export: 'Export', import: 'Import', exported: 'Settings exported.', imported: 'Settings imported.', 'err.import': 'Not a Hemo settings file',
    history: 'History', history_empty: 'No pages yet.', clear_history: 'Clear history', keep_history: 'Keep a history of visited pages',
    variables_help: 'Variables for patterns, headers, cookies, parameters and User-Agent:',
    keep_cache: 'Cache pages (shown again for up to 1 hour; Enter in the address bar reloads)', cache_size: 'Cache limit (MB)', clear_cache: 'Clear cache', cache_cleared: 'Cache cleared.',
    move_up: 'Move up', move_down: 'Move down',
    engine: 'Search engine', page_style: 'Page style (sites without a CSS rule)', css_preset: 'CSS preset', custom: 'Custom',
    section_general: 'General', section_search: 'Search', section_appearance: 'Appearance', section_privacy: 'Privacy and storage', how_rules: 'How rules work',
    open_link: 'Open', open_new_tab: 'Open in new tab', open_background: 'Open in background tab', copy_link: 'Copy link', download_md: 'Download as Markdown', reload: 'Reload', copied: 'Link copied.',
    back: 'Back', forward: 'Forward', home: 'Home', address: 'Address or search', favorite: 'Add to favorites',
    download: 'Download', theme: 'Light/dark theme', settings: 'Settings', page: 'Markdown page',
    favorites: 'Favorites', empty: 'Open a page and tap the star to keep it here.', language: 'Language', auto: 'Automatic',
    search_engine: 'Search address (%s is the text)', rules: 'Site rules', new_rule: 'New rule', save: 'Save',
    rules_help: 'Applied from top to bottom; the lower one wins. Patterns: *, *.google.*/ or regex:...',
    headers_help: 'With headers other than Accept, Accept-Language and DNT, the app downloads the page itself: page scripts do not get them, so they cannot leak to other domains.',
    flatpak_help: 'In the Flatpak, a CSS file must be in the Downloads folder.',
    pattern: 'Site pattern', headers: 'Headers (Name: value)', cookies: 'Cookies (name=value)',
    params: 'URL parameters (name=value)', css_light: 'Light CSS (URL or file)', css_dark: 'Dark CSS (URL or file)',
    css_replace: 'Replace the CSS of the rules above', remove: 'Remove', saved: 'Settings saved.',
    loading: 'Loading…', downloading: 'Downloading…', saved_at: 'Saved to',
    'err.empty': 'Type an address or a search.', 'err.invalid': 'Invalid address',
    'err.scheme': 'Only http and https addresses are accepted.', 'err.newline': 'Line break in a value',
    'err.data': 'The settings file is invalid', 'err.fetch': 'Could not reach', 'err.redirects': 'Too many redirects.',
    'err.temp': 'Invalid temporary path.', 'err.blood_missing': 'Blood was not found in the APK.',
    'err.extract': 'Could not extract Blood', 'err.blood': 'Could not run Blood', 'err.format': 'Unknown format.',
    'err.name': 'No free file name.', 'warn.protected': 'Protected headers: page scripts do not get them.',
    'warn.css': 'Could not load CSS',
  },
  'pt-BR': {
    find: 'Buscar na página', find_previous: 'Anterior', find_next: 'Próximo', close: 'Fechar',
    new_tab: 'Nova aba', close_tab: 'Fechar aba', backup: 'Backup', backup_help: 'O arquivo guarda favoritos, regras e preferências, inclusive tokens digitados em headers ou cookies. Importar substitui as configurações atuais.',
    export: 'Exportar', import: 'Importar', exported: 'Configurações exportadas.', imported: 'Configurações importadas.', 'err.import': 'Não é um arquivo de configurações do Hemo',
    history: 'Histórico', history_empty: 'Nenhuma página ainda.', clear_history: 'Limpar histórico', keep_history: 'Guardar histórico das páginas visitadas',
    variables_help: 'Variáveis para padrões, headers, cookies, parâmetros e User-Agent:',
    keep_cache: 'Guardar páginas em cache (reusadas por até 1 hora; Enter na barra de endereço recarrega)', cache_size: 'Limite do cache (MB)', clear_cache: 'Limpar cache', cache_cleared: 'Cache limpo.',
    move_up: 'Subir', move_down: 'Descer',
    engine: 'Motor de busca', page_style: 'Estilo das páginas (sites sem regra de CSS)', css_preset: 'CSS pronto', custom: 'Personalizado',
    section_general: 'Geral', section_search: 'Busca', section_appearance: 'Aparência', section_privacy: 'Privacidade e armazenamento', how_rules: 'Como as regras funcionam',
    open_link: 'Abrir', open_new_tab: 'Abrir em nova aba', open_background: 'Abrir em aba de fundo', copy_link: 'Copiar link', download_md: 'Baixar como Markdown', reload: 'Recarregar', copied: 'Link copiado.',
    back: 'Voltar', forward: 'Avançar', home: 'Início', address: 'Endereço ou busca', favorite: 'Salvar nos favoritos',
    download: 'Baixar', theme: 'Tema claro/escuro', settings: 'Configurações', page: 'Página em Markdown',
    favorites: 'Favoritos', empty: 'Abra uma página e toque na estrela para salvá-la aqui.', language: 'Idioma', auto: 'Automático',
    search_engine: 'Endereço de busca (%s é o texto)', rules: 'Regras por site', new_rule: 'Nova regra', save: 'Salvar',
    rules_help: 'Aplicadas de cima para baixo; a de baixo vence. Padrões: *, *.google.*/ ou regex:...',
    headers_help: 'Com headers além de Accept, Accept-Language e DNT, o app baixa a página ele mesmo: os scripts dela não os recebem, para não vazarem a outros domínios.',
    flatpak_help: 'No Flatpak, um CSS em arquivo precisa estar na pasta Downloads.',
    pattern: 'Padrão do site', headers: 'Headers (Nome: valor)', cookies: 'Cookies (nome=valor)',
    params: 'Parâmetros de URL (nome=valor)', css_light: 'CSS claro (URL ou arquivo)', css_dark: 'CSS escuro (URL ou arquivo)',
    css_replace: 'Substituir o CSS das regras acima', remove: 'Excluir', saved: 'Configurações salvas.',
    loading: 'Carregando…', downloading: 'Baixando…', saved_at: 'Salvo em',
    'err.empty': 'Digite um endereço ou uma busca.', 'err.invalid': 'Endereço inválido',
    'err.scheme': 'Só são aceitos endereços http e https.', 'err.newline': 'Quebra de linha em um valor',
    'err.data': 'O arquivo de configurações é inválido', 'err.fetch': 'Falha ao acessar', 'err.redirects': 'Redirecionamentos demais.',
    'err.temp': 'Caminho temporário inválido.', 'err.blood_missing': 'Blood não encontrado no APK.',
    'err.extract': 'Não foi possível extrair o Blood', 'err.blood': 'Não foi possível executar o Blood', 'err.format': 'Formato desconhecido.',
    'err.name': 'Sem nome de arquivo livre.', 'warn.protected': 'Headers protegidos: os scripts da página não os recebem.',
    'warn.css': 'Não foi possível carregar o CSS',
  },
  'es-ES': {
    find: 'Buscar en la página', find_previous: 'Anterior', find_next: 'Siguiente', close: 'Cerrar',
    new_tab: 'Nueva pestaña', close_tab: 'Cerrar pestaña', backup: 'Copia de seguridad', backup_help: 'El archivo guarda favoritos, reglas y preferencias, incluidos los tokens escritos en cabeceras o cookies. Importar sustituye los ajustes actuales.',
    export: 'Exportar', import: 'Importar', exported: 'Ajustes exportados.', imported: 'Ajustes importados.', 'err.import': 'No es un archivo de ajustes de Hemo',
    history: 'Historial', history_empty: 'Todavía no hay páginas.', clear_history: 'Borrar historial', keep_history: 'Guardar el historial de páginas visitadas',
    variables_help: 'Variables para patrones, cabeceras, cookies, parámetros y User-Agent:',
    keep_cache: 'Guardar páginas en caché (se reutilizan hasta 1 hora; Enter en la barra de direcciones recarga)', cache_size: 'Límite de caché (MB)', clear_cache: 'Borrar caché', cache_cleared: 'Caché borrada.',
    move_up: 'Subir', move_down: 'Bajar',
    engine: 'Motor de búsqueda', page_style: 'Estilo de las páginas (sitios sin regla de CSS)', css_preset: 'CSS predefinido', custom: 'Personalizado',
    section_general: 'General', section_search: 'Búsqueda', section_appearance: 'Apariencia', section_privacy: 'Privacidad y almacenamiento', how_rules: 'Cómo funcionan las reglas',
    open_link: 'Abrir', open_new_tab: 'Abrir en una pestaña nueva', open_background: 'Abrir en una pestaña en segundo plano', copy_link: 'Copiar enlace', download_md: 'Descargar como Markdown', reload: 'Recargar', copied: 'Enlace copiado.',
    back: 'Atrás', forward: 'Adelante', home: 'Inicio', address: 'Dirección o búsqueda', favorite: 'Añadir a favoritos',
    download: 'Descargar', theme: 'Tema claro/oscuro', settings: 'Ajustes', page: 'Página en Markdown',
    favorites: 'Favoritos', empty: 'Abre una página y pulsa la estrella para guardarla aquí.', language: 'Idioma', auto: 'Automático',
    search_engine: 'Dirección de búsqueda (%s es el texto)', rules: 'Reglas por sitio', new_rule: 'Nueva regla', save: 'Guardar',
    rules_help: 'Se aplican de arriba abajo; la de abajo gana. Patrones: *, *.google.*/ o regex:...',
    headers_help: 'Con cabeceras distintas de Accept, Accept-Language y DNT, la aplicación descarga la página: sus scripts no las reciben, para que no se filtren a otros dominios.',
    flatpak_help: 'En Flatpak, un archivo CSS debe estar en la carpeta Descargas.',
    pattern: 'Patrón del sitio', headers: 'Cabeceras (Nombre: valor)', cookies: 'Cookies (nombre=valor)',
    params: 'Parámetros de URL (nombre=valor)', css_light: 'CSS claro (URL o archivo)', css_dark: 'CSS oscuro (URL o archivo)',
    css_replace: 'Sustituir el CSS de las reglas anteriores', remove: 'Eliminar', saved: 'Ajustes guardados.',
    loading: 'Cargando…', downloading: 'Descargando…', saved_at: 'Guardado en',
    'err.empty': 'Escribe una dirección o una búsqueda.', 'err.invalid': 'Dirección no válida',
    'err.scheme': 'Solo se aceptan direcciones http y https.', 'err.newline': 'Salto de línea en un valor',
    'err.data': 'El archivo de ajustes no es válido', 'err.fetch': 'No se pudo acceder a', 'err.redirects': 'Demasiadas redirecciones.',
    'err.temp': 'Ruta temporal no válida.', 'err.blood_missing': 'No se encontró Blood en el APK.',
    'err.extract': 'No se pudo extraer Blood', 'err.blood': 'No se pudo ejecutar Blood', 'err.format': 'Formato desconocido.',
    'err.name': 'No hay un nombre de archivo libre.', 'warn.protected': 'Cabeceras protegidas: los scripts de la página no las reciben.',
    'warn.css': 'No se pudo cargar el CSS',
  },
};

// A chosen language wins; otherwise the first device language that is available.
function resolveLanguage(chosen, preferred = []) {
  if (MESSAGES[chosen]) return chosen;
  for (const tag of preferred) {
    const prefix = String(tag).slice(0, 2).toLowerCase();
    if (prefix === 'en') return 'en';
    if (prefix === 'pt') return 'pt-BR';
    if (prefix === 'es') return 'es-ES';
  }
  return 'en';
}

// Accepts `key` or `key|detail`; unknown text (such as Blood's own errors) is kept.
function translate(language, message) {
  const [key, ...detail] = String(message).split('|');
  const text = MESSAGES[language]?.[key] ?? MESSAGES.en[key];
  if (!text) return String(message);
  return detail.length ? `${text}: ${detail.join('|')}` : text;
}
if (typeof module !== 'undefined') module.exports = { MESSAGES, resolveLanguage, translate };
