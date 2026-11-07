/**
 * Claude Project Bridge — browser half.
 *
 * Adds one entry to the left sidebar rail and one page to the main column.
 * The page reports what the session's project contributes from `.claude`:
 * CLAUDE.md, skills and agents. It reads through the shipped `workspaceFiles`
 * Remote namespace for the session currently bound to the main panel, so it
 * never needs a private host RPC.
 *
 * @module @local/dsh-claude-bridge/client
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-claude-bridge',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'claudeBridge'
    const PANEL_ID = 'claude-bridge'
    const MAX_ROWS = 40
    const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

    const en = {
      panel: 'Claude project',
      title: 'Claude project bridge',
      subtitle: 'Project instructions, agents and skills that this session can use.',
      refresh: 'Rescan',
      scanning: 'Scanning .claude…',
      claudeTitle: 'CLAUDE.md',
      claudeFound: 'Loaded as workspace instructions',
      claudeMissing: 'Not present in the project root',
      skillsTitle: '.claude/skills',
      agentsTitle: '.claude/agents',
      skillsEmpty: 'No project skills found.',
      agentsEmpty: 'No project agents found.',
      noSession: 'Open a session to inspect its project.',
      noFiles: 'Workspace file access is not available in this build.',
      error: 'The project files could not be read.',
      agentsNote: 'Each agent is published to the model as an agent-<name> skill.',
      modelNote: 'The model loads these on demand with the skill tool.',
      pathLabel: 'Working directory',
      countSkills: 'skills',
      countAgents: 'agents',
      source: 'from',
      hiddenTag: 'model-hidden',
      hiddenHint: 'disable-model-invocation: true — kept out of the model catalog.',
    }

    const ru = {
      panel: 'Проект Claude',
      title: 'Мост проекта Claude',
      subtitle: 'Инструкции, агенты и скиллы проекта, доступные этой сессии.',
      refresh: 'Обновить',
      scanning: 'Сканирую .claude…',
      claudeTitle: 'CLAUDE.md',
      claudeFound: 'Загружен как инструкции рабочей области',
      claudeMissing: 'В корне проекта не найден',
      skillsTitle: '.claude/skills',
      agentsTitle: '.claude/agents',
      skillsEmpty: 'Скиллы проекта не найдены.',
      agentsEmpty: 'Агенты проекта не найдены.',
      noSession: 'Откройте сессию, чтобы увидеть её проект.',
      noFiles: 'Доступ к файлам рабочей области в этой сборке недоступен.',
      error: 'Не удалось прочитать файлы проекта.',
      agentsNote: 'Каждый агент публикуется для модели как скилл agent-<имя>.',
      modelNote: 'Модель загружает их по требованию через инструмент skill.',
      pathLabel: 'Рабочий каталог',
      countSkills: 'скиллов',
      countAgents: 'агентов',
      source: 'из',
      hiddenTag: 'скрыт от модели',
      hiddenHint: 'disable-model-invocation: true — не попадает в каталог модели.',
    }

    const zh = {
      panel: 'Claude 项目',
      title: 'Claude 项目桥',
      subtitle: '本会话可用的项目指令、代理与技能。',
      refresh: '重新扫描',
      scanning: '正在扫描 .claude…',
      claudeTitle: 'CLAUDE.md',
      claudeFound: '已作为工作区指令加载',
      claudeMissing: '项目根目录中不存在',
      skillsTitle: '.claude/skills',
      agentsTitle: '.claude/agents',
      skillsEmpty: '未找到项目技能。',
      agentsEmpty: '未找到项目代理。',
      noSession: '请打开一个会话以查看其项目。',
      noFiles: '此构建中无法访问工作区文件。',
      error: '无法读取项目文件。',
      agentsNote: '每个代理都会以 agent-<名称> 技能的形式提供给模型。',
      modelNote: '模型会通过 skill 工具按需加载这些内容。',
      pathLabel: '工作目录',
      countSkills: '个技能',
      countAgents: '个代理',
      source: '来自',
      hiddenTag: '对模型隐藏',
      hiddenHint: 'disable-model-invocation: true — 不会进入模型目录。',
    }

    const S = {
      page: {
        height: '100%',
        overflowY: 'auto',
        background: 'var(--dsw-alias-bg-base)',
        color: 'var(--dsw-alias-label-primary)',
        boxSizing: 'border-box',
        padding: '28px 32px 48px',
      },
      inner: {
        maxWidth: 780,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      },
      header: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: 14,
      },
      mark: {
        flex: '0 0 auto',
        width: 40,
        height: 40,
        borderRadius: 11,
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--dsw-alias-brand-primary)',
      },
      title: {
        margin: 0,
        fontSize: 19,
        lineHeight: '26px',
        fontWeight: 600,
        letterSpacing: '-0.01em',
      },
      subtitle: {
        margin: '3px 0 0',
        fontSize: 13,
        lineHeight: '19px',
        color: 'var(--dsw-alias-label-secondary)',
      },
      toolbar: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 14px',
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 10,
        background: 'var(--dsw-alias-bg-layer-1)',
      },
      pathWrap: {
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        minWidth: 0,
      },
      pathLabel: {
        fontSize: 11,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        color: 'var(--dsw-alias-label-secondary)',
      },
      pathValue: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 12,
        lineHeight: '18px',
        color: 'var(--dsw-alias-label-primary)',
        overflowWrap: 'anywhere',
      },
      button: {
        appearance: 'none',
        flex: '0 0 auto',
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)',
        font: 'inherit',
        fontSize: 12,
        lineHeight: '18px',
        padding: '5px 12px',
        borderRadius: 8,
        cursor: 'pointer',
      },
      card: {
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 12,
        background: 'var(--dsw-alias-bg-layer-1)',
        overflow: 'hidden',
      },
      cardHead: {
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 12,
        padding: '11px 16px',
        borderBottom: '1px solid var(--dsw-alias-border-l1)',
      },
      cardTitle: {
        margin: 0,
        fontSize: 13,
        lineHeight: '18px',
        fontWeight: 600,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      },
      cardMeta: {
        fontSize: 12,
        color: 'var(--dsw-alias-label-secondary)',
        whiteSpace: 'nowrap',
      },
      row: {
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        padding: '10px 16px',
        borderTop: '1px solid var(--dsw-alias-border-l1)',
      },
      rowHead: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        minWidth: 0,
      },
      rowName: {
        flex: '1 1 auto',
        minWidth: 0,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 13,
        lineHeight: '18px',
        fontWeight: 500,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      },
      rowDesc: {
        fontSize: 12,
        lineHeight: '18px',
        color: 'var(--dsw-alias-label-secondary)',
        display: '-webkit-box',
        WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
      },
      tag: {
        flex: '0 0 auto',
        maxWidth: 260,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        fontSize: 11,
        lineHeight: '16px',
        padding: '0 6px',
        borderRadius: 5,
        border: '1px solid var(--dsw-alias-border-l1)',
        color: 'var(--dsw-alias-label-secondary)',
      },
      tagHidden: {
        flex: '0 0 auto',
        fontSize: 11,
        lineHeight: '16px',
        padding: '0 6px',
        borderRadius: 5,
        border: '1px dashed var(--dsw-alias-border-l2)',
        color: 'var(--dsw-alias-state-warn-primary)',
      },
      statusRow: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '12px 16px',
        fontSize: 13,
        lineHeight: '19px',
      },
      dotOk: {
        width: 7,
        height: 7,
        borderRadius: '50%',
        background: 'var(--dsw-alias-state-success-primary)',
        flex: '0 0 auto',
      },
      dotIdle: {
        width: 7,
        height: 7,
        borderRadius: '50%',
        background: 'var(--dsw-alias-state-idle-primary)',
        flex: '0 0 auto',
      },
      mute: {
        padding: '12px 16px',
        fontSize: 12,
        lineHeight: '18px',
        color: 'var(--dsw-alias-label-secondary)',
      },
      note: {
        margin: 0,
        fontSize: 12,
        lineHeight: '18px',
        color: 'var(--dsw-alias-label-secondary)',
      },
      errorText: {
        padding: '12px 16px',
        fontSize: 12,
        lineHeight: '18px',
        color: 'var(--dsw-alias-state-error-primary)',
      },
    }

    /**
     * Normalize one generated Remote answer.
     *
     * @param {unknown} result - a RemoteResult or a bare value.
     * @returns {any} the value, or undefined for a business failure.
     */
    function unwrap(result) {
      if (result !== null && typeof result === 'object' && 'ok' in result) {
        return result.ok === true ? result.value : undefined
      }
      return result
    }

    /**
     * Join one workspace path segment with forward slashes, matching the
     * workspace-path grammar used on both sides of the wire.
     *
     * @param {string} base - absolute directory.
     * @param {string} name - child name.
     * @returns {string} the joined path.
     */
    function joinPath(base, name) {
      return `${base.replace(/[\\/]+$/, '').replace(/\\/g, '/')}/${name}`
    }

    /**
     * Read the flat YAML frontmatter subset Claude files use.
     *
     * @param {string} text - complete file text.
     * @returns {{data: Record<string, string>, body: string}} frontmatter and body.
     */
    function parseFrontmatter(text) {
      if (typeof text !== 'string' || text.length === 0) return { data: {}, body: '' }
      const source = text.replace(/^\uFEFF/, '')
      const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)
      if (match === null) return { data: {}, body: source }
      const data = {}
      for (const line of match[1].split(/\r?\n/)) {
        if (line.length === 0 || /^[ \t]/.test(line) || line.trimStart().startsWith('#')) continue
        const separator = line.indexOf(':')
        if (separator <= 0) continue
        const key = line.slice(0, separator).trim()
        let value = line.slice(separator + 1).trim()
        if (value.length === 0) continue
        if ((value.startsWith('"') && value.endsWith('"') && value.length > 1)
          || (value.startsWith("'") && value.endsWith("'") && value.length > 1)) {
          value = value.slice(1, -1)
        }
        data[key] = value
      }
      return { data, body: source.slice(match[0].length) }
    }

    /**
     * Take the first meaningful body line as a fallback description.
     *
     * @param {string} body - markdown body.
     * @returns {string} one line, or an empty string.
     */
    function firstLine(body) {
      if (typeof body !== 'string') return ''
      for (const line of body.split(/\r?\n/)) {
        const trimmed = line.replace(/^[#>*\-\s]+/, '').trim()
        if (trimmed.length > 0) return trimmed.length > 240 ? `${trimmed.slice(0, 239)}…` : trimmed
      }
      return ''
    }

    /**
     * Reduce a name to kebab case, mirroring the host half.
     *
     * @param {string} value - raw name.
     * @returns {string} the kebab-case name, possibly empty.
     */
    function normalizeName(value) {
      if (typeof value !== 'string') return ''
      return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64)
    }

    /**
     * Read the session bound to the main panel, falling back to the first
     * catalogued session that carries a working directory.
     *
     * @param {any} snapshot - the sessions snapshot.
     * @returns {any} the session row, or undefined.
     */
    function pickSession(snapshot) {
      if (snapshot === null || typeof snapshot !== 'object') return undefined
      const byId = snapshot.byId !== null && typeof snapshot.byId === 'object' ? snapshot.byId : {}
      const rows = Object.values(byId)
      const retained = rows.find((row) => row && typeof row === 'object'
        && row.retainedBy && (row.retainedBy.mainView || 0) > 0)
      if (retained !== undefined) return retained
      const ordered = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(byId)
      for (const id of ordered) {
        const row = byId[id]
        if (row && typeof row.cwd === 'string' && row.cwd.length > 0) return row
      }
      return rows.find((row) => row && typeof row.cwd === 'string' && row.cwd.length > 0)
    }

    /**
     * Build the browser plugin component set for one client context.
     *
     * @param {any} ctx - the Client Cordis context.
     * @returns {Function} the main-panel component.
     */
    function createPanel(ctx) {
      const filesApi = () => {
        const remote = ctx.remote
        if (remote !== null && typeof remote === 'object') {
          const direct = remote.workspaceFiles
          if (direct !== null && typeof direct === 'object' && typeof direct.list === 'function') return direct
        }
        const named = typeof ctx.get === 'function' ? ctx.get('remote.workspaceFiles') : undefined
        if (named !== null && typeof named === 'object' && typeof named.list === 'function') return named
        return undefined
      }

      const listDirectory = async (files, sessionId, path, signal) => {
        try {
          const value = unwrap(await files.list(sessionId, path, signal))
          return value !== null && typeof value === 'object' && Array.isArray(value.entries) ? value.entries : []
        } catch {
          return []
        }
      }

      const readFile = async (files, sessionId, path, signal) => {
        try {
          const value = unwrap(await files.read(sessionId, path, {}, signal))
          return value !== null && typeof value === 'object' && typeof value.text === 'string' ? value.text : ''
        } catch {
          return ''
        }
      }

      const hasFile = async (files, sessionId, path, signal) => {
        try {
          return unwrap(await files.stat(sessionId, path, signal)) !== undefined
        } catch {
          return false
        }
      }

      const collectEntries = async (files, sessionId, root, folder, kind, signal) => {
        const directory = joinPath(joinPath(root, '.claude'), folder)
        const entries = await listDirectory(files, sessionId, directory, signal)
        const picked = entries
          .filter((entry) => entry !== null && typeof entry === 'object' && typeof entry.name === 'string')
          .slice(0, MAX_ROWS)
        const rows = await Promise.all(picked.map(async (entry) => {
          const name = entry.name
          const isDirectory = entry.kind === 'directory' || entry.type === 'directory' || entry.isDirectory === true
          let file
          if (isDirectory) file = joinPath(joinPath(directory, name), 'SKILL.md')
          else if (name.toLowerCase().endsWith('.md')) file = joinPath(directory, name)
          else return undefined
          const text = await readFile(files, sessionId, file, signal)
          const parsed = parseFrontmatter(text)
          const base = normalizeName(parsed.data.name) || normalizeName(name.replace(/\.md$/i, ''))
          if (!KEBAB.test(base)) return undefined
          return {
            name: kind === 'agent' ? `agent-${base}` : base,
            description: (parsed.data.description || firstLine(parsed.body) || '').trim(),
            relative: `.claude/${folder}/${isDirectory ? `${name}/SKILL.md` : name}`,
            modelHidden: kind === 'skill'
              && /^(true|yes|on|1)$/i.test(String(parsed.data['disable-model-invocation'] || '').trim()),
          }
        }))
        return rows.filter((row) => row !== undefined)
      }

      const discover = async (files, sessionId, cwd, signal) => {
        const root = cwd.replace(/[\\/]+$/, '')
        const claudePath = joinPath(root, 'CLAUDE.md')
        const [claudeMd, skills, agents] = await Promise.all([
          hasFile(files, sessionId, claudePath, signal),
          collectEntries(files, sessionId, root, 'skills', 'skill', signal),
          collectEntries(files, sessionId, root, 'agents', 'agent', signal),
        ])
        let claudePreview = ''
        if (claudeMd) {
          const text = await readFile(files, sessionId, claudePath, signal)
          claudePreview = text
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line.length > 0 && !line.startsWith('#'))
            .slice(0, 2)
            .join(' ')
          if (claudePreview.length > 240) claudePreview = `${claudePreview.slice(0, 239)}…`
        }
        return { claudeMd, claudePreview, skills, agents }
      }

      return function ClaudeBridgePanel(props) {
        const t = typeof props.t === 'function' ? props.t : (key) => en[key] || key
        const sessionsHook = props.useSessions
        const snapshot = typeof sessionsHook === 'function' ? sessionsHook((value) => value) : undefined
        const session = pickSession(snapshot)
        const rawId = session && (session.id !== undefined ? session.id : session.sessionId)
        const sessionId = typeof rawId === 'string' ? rawId : undefined
        const cwd = session && typeof session.cwd === 'string' && session.cwd.length > 0 ? session.cwd : undefined
        const [nonce, setNonce] = React.useState(0)
        const [state, setState] = React.useState({
          status: 'idle',
          cwd: undefined,
          claudeMd: false,
          claudePreview: '',
          skills: [],
          agents: [],
          error: '',
        })

        React.useEffect(() => {
          if (sessionId === undefined || cwd === undefined) {
            setState({ status: 'no-session', cwd: undefined, claudeMd: false, claudePreview: '', skills: [], agents: [], error: '' })
            return undefined
          }
          const files = filesApi()
          if (files === undefined) {
            setState({ status: 'no-files', cwd, claudeMd: false, claudePreview: '', skills: [], agents: [], error: '' })
            return undefined
          }
          let cancelled = false
          const controller = new AbortController()
          setState((previous) => ({ ...previous, status: 'loading', cwd }))
          discover(files, sessionId, cwd, controller.signal).then((result) => {
            if (cancelled) return
            setState({ status: 'ready', cwd, error: '', ...result })
          }).catch((error) => {
            if (cancelled) return
            setState({
              status: 'error',
              cwd,
              claudeMd: false,
              claudePreview: '',
              skills: [],
              agents: [],
              error: error && typeof error.message === 'string' ? error.message : String(error),
            })
          })
          return () => {
            cancelled = true
            controller.abort()
          }
        }, [sessionId, cwd, nonce])

        const statusLine = (() => {
          if (state.status === 'loading') return en.scanning
          if (state.status === 'no-session') return t('noSession')
          if (state.status === 'no-files') return t('noFiles')
          if (state.status === 'error') return t('error')
          return undefined
        })()

        const renderRows = (rows, empty, prefix) => {
          if (state.status === 'loading') return h('div', { style: S.mute }, t('scanning'))
          if (rows.length === 0) return h('div', { style: S.mute }, empty)
          return rows.map((row) => h('div', { key: `${prefix}-${row.name}`, style: S.row },
            h('div', { style: S.rowHead },
              h('span', { style: S.rowName, title: row.name }, row.name),
              h('span', { style: S.tag, title: row.relative }, row.relative),
              row.modelHidden === true
                ? h('span', { style: S.tagHidden, title: t('hiddenHint') }, t('hiddenTag'))
                : null,
            ),
            row.description.length > 0
              ? h('div', { style: S.rowDesc }, row.description)
              : null,
          ))
        }

        const card = (title, meta, body) => h('section', { style: S.card },
          h('div', { style: S.cardHead },
            h('h2', { style: S.cardTitle }, title),
            meta !== undefined ? h('span', { style: S.cardMeta }, meta) : null,
          ),
          body,
        )

        const claudeBody = state.status === 'ready'
          ? h('div', null,
            h('div', { style: S.statusRow },
              h('span', { style: state.claudeMd ? S.dotOk : S.dotIdle, 'aria-hidden': 'true' }),
              h('span', null, state.claudeMd ? t('claudeFound') : t('claudeMissing')),
            ),
            state.claudePreview.length > 0
              ? h('div', { style: { ...S.rowDesc, padding: '0 16px 13px' }, title: state.claudePreview }, state.claudePreview)
              : null,
          )
          : h('div', { style: S.mute }, t('scanning'))

        return h('div', { style: S.page },
          h('div', { style: S.inner },
            h('header', { style: S.header },
              h('div', { style: S.mark, 'aria-hidden': 'true' }, h(ClaudeMark, { size: 22 })),
              h('div', { style: { minWidth: 0 } },
                h('h1', { style: S.title }, t('title')),
                h('p', { style: S.subtitle }, t('subtitle')),
              ),
            ),
            h('div', { style: S.toolbar },
              h('div', { style: S.pathWrap },
                h('span', { style: S.pathLabel }, t('pathLabel')),
                h('span', { style: S.pathValue, title: state.cwd || cwd || '' }, state.cwd || cwd || '—'),
              ),
              h('button', {
                type: 'button',
                style: S.button,
                onClick: () => setNonce((value) => value + 1),
                disabled: state.status === 'loading',
              }, t('refresh')),
            ),
            statusLine !== undefined
              ? h('div', { style: S.card }, h('div', { style: S.statusRow },
                h('span', { style: S.dotIdle, 'aria-hidden': 'true' }),
                h('span', null, statusLine),
                state.status === 'error' && state.error.length > 0
                  ? h('span', { style: S.errorText }, state.error)
                  : null,
              ))
              : null,
            card(t('claudeTitle'), undefined, claudeBody),
            card(t('skillsTitle'), `${state.skills.length} ${t('countSkills')}`, renderRows(state.skills, t('skillsEmpty'), 'skill')),
            card(t('agentsTitle'), `${state.agents.length} ${t('countAgents')}`, renderRows(state.agents, t('agentsEmpty'), 'agent')),
            h('p', { style: S.note }, t('agentsNote')),
            h('p', { style: S.note }, t('modelNote')),
          ),
        )
      }
    }

    /**
     * The left-sidebar glyph: an eight-ray spark with a solid core.
     *
     * @param {{size?: number, active?: boolean}} props - owner-provided presentation props.
     * @returns {any} the SVG element.
     */
    function ClaudeMark(props) {
      const size = typeof props.size === 'number' && props.size > 0 ? props.size : 20
      const strokeWidth = props.active === true ? 1.9 : 1.5
      return h('svg', {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { display: 'block' },
      },
      h('g', { stroke: 'currentColor', strokeWidth, strokeLinecap: 'round' },
        h('path', { d: 'M12 3.2v17.6M3.2 12h17.6M5.8 5.8l12.4 12.4M18.2 5.8L5.8 18.2' }),
      ),
      h('circle', { cx: 12, cy: 12, r: 2.1, fill: 'currentColor' }))
    }

    /**
     * Register the dictionaries, the left-sidebar entry and the main page.
     *
     * @param {any} ctx - the Client Cordis context.
     * @returns {void}
     */
    function apply(ctx) {
      const addDictionary = (locale, dictionary) => ctx.effect(() => {
        try {
          return ctx.locale.register(NS, locale, dictionary)
        } catch {
          // A deployment that rejects an optional language keeps the other dictionaries.
          return () => {}
        }
      }, `claude-bridge: ${locale} dictionary`)
      addDictionary('en', en)
      addDictionary('ru', ru)
      addDictionary('zh', zh)
      const t = ctx.locale.bind(NS)
      const Panel = createPanel(ctx)
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
      }, Panel))
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 20,
        locale: NS,
        label: () => t('panel'),
      }, ClaudeMark))
    }

    return {
      inject: ['slots', 'locale', 'remote'],
      apply,
    }
  },
})
