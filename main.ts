import { 
	App, 
	Plugin, 
	PluginSettingTab, 
	Setting, 
	Modal, 
	Notice,
	ButtonComponent,
	normalizePath
} from 'obsidian';

interface PluginTranslatorSettings {
	// 翻译服务类型
	translateService: 'ollama' | 'openai';
	// Ollama 设置
	ollamaUrl: string;
	ollamaModel: string;
	// OpenAI API 设置
	apiUrl: string;
	apiKey: string;
	apiModel: string;
	// 通用设置
	targetLang: string;
	batchSize: number;
	autoBackup: boolean;
	autoReload: boolean;
}

const DEFAULT_SETTINGS: PluginTranslatorSettings = {
	translateService: 'ollama',
	ollamaUrl: 'http://localhost:11434',
	ollamaModel: 'qwen2.5:7b',
	apiUrl: 'https://api.openai.com/v1',
	apiKey: '',
	apiModel: 'gpt-3.5-turbo',
	targetLang: 'zh-CN',
	batchSize: 10,
	autoBackup: true,
	autoReload: true
};

interface TranslatableItem {
	original: string;
	translated: string;
	context: string;
}

interface PluginInfo {
	id: string;
	name: string;
	description: string;
	version: string;
	author: string;
	path: string;
	isTranslated: boolean;
	isEnabled: boolean;
}

export default class PluginTranslator extends Plugin {
	settings: PluginTranslatorSettings = DEFAULT_SETTINGS;
	translatedPlugins: Set<string> = new Set();

	async onload() {
		await this.loadSettings();
		
		// 动态注入样式（确保生效）
		this.injectStyles();
		
		this.addRibbonIcon('languages', 'Plugin Translator', () => {
			new TranslatorModal(this.app, this).open();
		});

		this.addSettingTab(new TranslatorSettingTab(this.app, this));

		this.addCommand({
			id: 'open-translator',
			name: '打开翻译器',
			callback: () => {
				new TranslatorModal(this.app, this).open();
			}
		});

		console.log('Plugin Translator loaded');
	}

	onunload() {
		console.log('Plugin Translator unloaded');
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	// 动态注入样式（解决 CSS 不生效问题）
	injectStyles() {
		const styleId = 'plugin-translator-styles';
		if (document.getElementById(styleId)) return;
		
		const style = document.createElement('style');
		style.id = styleId;
		style.textContent = `
			.plugin-translator-modal {
				width: 90vw !important;
				max-width: 1200px !important;
				min-width: 700px !important;
			}
			.plugin-translator-modal .modal-content {
				padding: 20px;
			}
			.plugin-translator-modal h2 {
				margin: 0 0 16px 0;
				font-size: 1.4em;
			}
			.translator-status {
				padding: 10px 16px;
				background: var(--background-secondary);
				border-radius: 8px;
				margin-bottom: 16px;
				display: flex;
				gap: 20px;
				align-items: center;
				flex-wrap: wrap;
				font-size: 0.95em;
			}
			.translator-status .status-ok {
				color: var(--text-success);
				font-weight: 600;
			}
			.translator-status .status-error {
				color: var(--text-error);
				font-weight: 600;
			}
			.plugin-list {
				border: 1px solid var(--background-modifier-border);
				border-radius: 8px;
				overflow: hidden;
				max-height: 500px;
				overflow-y: auto;
			}
			.plugin-item.header {
				background: var(--background-secondary);
				font-weight: 600;
				font-size: 0.85em;
				color: var(--text-muted);
				text-transform: uppercase;
				letter-spacing: 0.5px;
				border-bottom: 2px solid var(--background-modifier-border);
			}
			.plugin-item {
				display: grid !important;
				grid-template-columns: 1fr 80px 80px 100px !important;
				align-items: center;
				padding: 12px 20px;
				border-bottom: 1px solid var(--background-modifier-border-hover);
				gap: 16px;
			}
			.plugin-item:last-child {
				border-bottom: none;
			}
			.plugin-item:hover {
				background: var(--background-secondary-alt);
			}
			.plugin-item .col-name {
				min-width: 0;
				overflow: hidden;
			}
			.plugin-item .col-name strong {
				display: block;
				font-size: 1.05em;
				margin-bottom: 3px;
				white-space: nowrap;
				overflow: hidden;
				text-overflow: ellipsis;
			}
			.plugin-item .col-name small {
				display: block;
				color: var(--text-muted);
				font-size: 0.85em;
				line-height: 1.3;
				white-space: nowrap;
				overflow: hidden;
				text-overflow: ellipsis;
			}
			.plugin-item .col-version {
				color: var(--text-muted);
				font-size: 0.9em;
				font-family: var(--font-monospace);
				text-align: center;
				white-space: nowrap;
			}
			.plugin-item .col-status {
				font-size: 0.9em;
				text-align: center;
				white-space: nowrap;
			}
			.plugin-item .col-status.translated {
				color: var(--text-success);
				font-weight: 600;
			}
			.plugin-item .col-action {
				display: flex;
				justify-content: flex-end;
			}
			.plugin-item .col-action button {
				font-size: 0.85em;
				padding: 5px 14px;
				min-width: 60px;
				white-space: nowrap;
			}
			.translator-tips {
				margin-top: 16px;
				padding: 12px 16px;
				background: var(--background-secondary);
				border-radius: 8px;
				font-size: 0.9em;
				border-left: 3px solid var(--interactive-accent);
			}
			.translator-tips p {
				margin: 0;
				color: var(--text-muted);
				line-height: 1.5;
			}
		`;
		document.head.appendChild(style);
	}

	// 获取所有已安装插件
	async getInstalledPlugins(): Promise<PluginInfo[]> {
		const plugins: PluginInfo[] = [];
		const pluginsPath = normalizePath(`${this.app.vault.configDir}/plugins`);
		
		try {
			const adapter = this.app.vault.adapter;
			const pluginFolders = await adapter.list(pluginsPath);
			
			// 获取已启用的插件列表
			const enabledPlugins = (this.app as any).plugins?.enabledPlugins || new Set();
			
			for (const folder of pluginFolders.folders) {
				const folderName = folder.split('/').pop() || folder;
				if (folderName === 'plugin-translator') continue;
				
				try {
					const manifestPath = normalizePath(`${folder}/manifest.json`);
					const manifestContent = await adapter.read(manifestPath);
					const manifest = JSON.parse(manifestContent);
					
					const backupPath = normalizePath(`${folder}/main.js.backup`);
					const isTranslated = await adapter.exists(backupPath);
					const isEnabled = enabledPlugins.has(manifest.id);
					
					plugins.push({
						id: manifest.id,
						name: manifest.name,
						description: manifest.description || '',
						version: manifest.version,
						author: manifest.author || '',
						path: folder,
						isTranslated,
						isEnabled
					});
				} catch (e) {}
			}
		} catch (e) {
			console.error('Failed to load plugins:', e);
		}
		
		return plugins.sort((a, b) => a.name.localeCompare(b.name));
	}

	// 提取可翻译文本
	async extractTranslatableText(pluginPath: string): Promise<TranslatableItem[]> {
		const items: TranslatableItem[] = [];
		const mainJsPath = normalizePath(`${pluginPath}/main.js`);
		
		try {
			const content = await this.app.vault.adapter.read(mainJsPath);
			
			const patterns = [
				// Obsidian API 调用
				/{\s*text:\s*["']([^"']+)["']\s*}/g,
				/\.setName\(["']([^"']+)["']\)/g,
				/\.setDesc\(["']([^"']+)["']\)/g,
				/\.setPlaceholder\(["']([^"']+)["']\)/g,
				/\.createEl\([^,]+,\s*{\s*text:\s*["']([^"']+)["']/g,
				/\.setButtonText\(["']([^"']+)["']\)/g,
				/new Notice\(["']([^"']+)["']\)/g,
				
				// HTML 标签内的文本
				/<strong>([^<]{2,100})<\/strong>/g,
				/<button[^>]*>([^<]{2,100})<\/button>/g,
				/<span[^>]*>([^<]{2,100})<\/span>/g,
				/<div[^>]*>([^<]{2,100})<\/div>/g,
				/<h[1-6][^>]*>([^<]{2,100})<\/h[1-6]>/g,
				/<label[^>]*>([^<]{2,100})<\/label>/g,
				/<p[^>]*>([^<]{2,200})<\/p>/g,
				/<li[^>]*>([^<]{2,200})<\/li>/g,
				
				// 对象属性（Smart Connections 等插件使用）
				/name:\s*["']([^"']{2,100})["']/g,
				/description:\s*["']([^"']{2,300})["']/g,
				/title:\s*["']([^"']{2,100})["']/g,
				/label:\s*["']([^"']{2,100})["']/g,
				/placeholder:\s*["']([^"']{2,100})["']/g,
				/heading:\s*["']([^"']{2,100})["']/g,
				/heading_btn:\s*\[["']([^"']{2,100})["']/g,
				/default_group_name:\s*["']([^"']{2,100})["']/g,
				/option_\d+:\s*["'][^|]*\|([^"']{2,50})["']/g,  // 匹配 "value|Label" 格式
				
				// 其他 Obsidian API
				/\.setTitle\(["']([^"']+)["']\)/g,
				/\.setCaption\(["']([^"']+)["']\)/g,
				/\.setHeading\(["']([^"']+)["']\)/g,
				/\.addOption\(["'][^"']*["'],\s*["']([^"']{2,100})["']\)/g,
				/\.createEl\(["'][^"']*["'],\s*["']([^"']{2,100})["']\)/g,
				
				// 函数参数中的文本
				/create_settings_section_heading\(["']([^"']+)["']/g,
				/create_\w+_section\(["']([^"']+)["']/g,
				/show_\w+_modal\(["']([^"']+)["']/g,
				/modal\.title\s*=\s*["']([^"']+)["']/g,
				/modal\.content\s*=\s*["']([^"']+)["']/g
			];
			
			const seen = new Set<string>();
			
			for (const pattern of patterns) {
				let match;
				while ((match = pattern.exec(content)) !== null) {
					const text = match[1].trim();
					if (
						text.length < 2 ||
						text.length > 150 ||
						seen.has(text) ||
						/^\d+$/.test(text) ||
						/^[a-z_][a-z0-9_]*$/i.test(text) ||
						/^(text|class|style|div|span|href|src|http|id|type|name|value|data-|aria-)/i.test(text) ||
						/^[\{\}\[\]<>=!\/\.;]+$/.test(text)
					) {
						continue;
					}
					
					seen.add(text);
					items.push({
						original: text,
						translated: '',
						context: match[0].substring(0, 50)
					});
				}
			}
			
		} catch (e) {
			console.error('Failed to extract text:', e);
		}
		
		return items;
	}

	// 翻译文本（支持 Ollama 和 OpenAI API）
	async translateWithAI(texts: string[]): Promise<string[]> {
		if (this.settings.translateService === 'ollama') {
			return this.translateWithOllama(texts);
		} else {
			return this.translateWithOpenAI(texts);
		}
	}

	// Ollama 翻译
	async translateWithOllama(texts: string[]): Promise<string[]> {
		const url = `${this.settings.ollamaUrl}/api/generate`;
		const translations: string[] = [];
		
		for (let i = 0; i < texts.length; i += this.settings.batchSize) {
			const batch = texts.slice(i, i + this.settings.batchSize);
			const prompt = this.buildPrompt(batch);
			
			try {
				const response = await fetch(url, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						model: this.settings.ollamaModel,
						prompt: prompt,
						stream: false
					})
				});
				
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				
				const data = await response.json();
				const result = this.parseTranslationResponse(data.response, batch.length);
				translations.push(...result);
				
				new Notice(`翻译进度: ${Math.min(i + batch.length, texts.length)}/${texts.length}`);
				await new Promise(r => setTimeout(r, 500));
				
			} catch (e) {
				console.error('Translation error:', e);
				translations.push(...batch);
			}
		}
		
		return translations;
	}

	// OpenAI API 翻译
	async translateWithOpenAI(texts: string[]): Promise<string[]> {
		const url = `${this.settings.apiUrl}/chat/completions`;
		const translations: string[] = [];
		
		for (let i = 0; i < texts.length; i += this.settings.batchSize) {
			const batch = texts.slice(i, i + this.settings.batchSize);
			const prompt = this.buildPrompt(batch);
			
			try {
				const response = await fetch(url, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'Authorization': `Bearer ${this.settings.apiKey}`
					},
					body: JSON.stringify({
						model: this.settings.apiModel,
						messages: [
							{ role: 'system', content: 'You are a translator. Translate UI text concisely.' },
							{ role: 'user', content: prompt }
						],
						temperature: 0.3
					})
				});
				
				if (!response.ok) {
					const error = await response.text();
					throw new Error(`API Error: ${error}`);
				}
				
				const data = await response.json();
				const result = this.parseTranslationResponse(data.choices[0].message.content, batch.length);
				translations.push(...result);
				
				new Notice(`翻译进度: ${Math.min(i + batch.length, texts.length)}/${texts.length}`);
				await new Promise(r => setTimeout(r, 200));
				
			} catch (e: any) {
				console.error('Translation error:', e);
				new Notice(`翻译失败: ${e.message || e}`, 5000);
				translations.push(...batch);
			}
		}
		
		return translations;
	}

	// 构建翻译提示词
	buildPrompt(texts: string[]): string {
		const langMap: Record<string, string> = {
			'zh-CN': '简体中文',
			'zh-TW': '繁体中文',
			'ja': '日语',
			'ko': '韩语',
			'fr': '法语',
			'de': '德语',
			'es': '西班牙语'
		};
		
		const targetLang = langMap[this.settings.targetLang] || '简体中文';
		
		return `请将以下 UI 界面文本翻译成${targetLang}。

规则：
1. 保持简洁，适合软件界面使用
2. 不要翻译代码、变量名、HTML标签
3. 保持原有的标点符号和格式
4. 每行一个翻译结果，格式为 "数字. 翻译内容"

待翻译文本：
${texts.map((t, i) => `${i + 1}. ${t}`).join('\n')}

翻译结果：`;
	}

	// 解析翻译响应
	parseTranslationResponse(response: string, expectedCount: number): string[] {
		const lines = response.split('\n').filter(l => l.trim());
		const translations: string[] = [];
		
		for (const line of lines) {
			const match = line.match(/^\d+\.\s*(.+)$/);
			if (match) {
				translations.push(match[1].trim());
			}
		}
		
		if (translations.length < expectedCount) {
			const parts = response.split(/\n\d+\./).filter(p => p.trim());
			if (parts.length >= expectedCount) {
				return parts.slice(0, expectedCount).map(p => p.replace(/^\d+\./, '').trim());
			}
		}
		
		while (translations.length < expectedCount) {
			translations.push('');
		}
		
		return translations.slice(0, expectedCount);
	}

	// 注入翻译
	async injectTranslation(pluginPath: string, translations: Map<string, string>): Promise<boolean> {
		const mainJsPath = normalizePath(`${pluginPath}/main.js`);
		const backupPath = normalizePath(`${pluginPath}/main.js.backup`);
		
		try {
			const adapter = this.app.vault.adapter;
			const originalContent = await adapter.read(mainJsPath);
			
			if (this.settings.autoBackup) {
				await adapter.write(backupPath, originalContent);
			}
			
			let newContent = originalContent;
			let replaceCount = 0;
			const sortedEntries = Array.from(translations.entries())
				.sort((a, b) => b[0].length - a[0].length);
			
			for (const [original, translated] of sortedEntries) {
				if (!translated || translated === original) continue;
				
				// 方法1: 直接替换带引号的字符串（最精确）
				const quotePatterns = [`"${original}"`, `'${original}'`];
				for (const pattern of quotePatterns) {
					if (newContent.includes(pattern)) {
						const newPattern = pattern === `"${original}"` 
							? `"${translated}"` 
							: `'${translated}'`;
						newContent = newContent.split(pattern).join(newPattern);
						replaceCount++;
					}
				}
				
				// 方法2: 替换 HTML 标签内的文本
				const htmlTags = ['strong', 'button', 'span', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'label', 'p', 'li'];
				for (const tag of htmlTags) {
					const simpleTag = `<${tag}>${original}</${tag}>`;
					if (newContent.includes(simpleTag)) {
						newContent = newContent.split(simpleTag).join(`<${tag}>${translated}</${tag}>`);
						replaceCount++;
					}
				}
				
				// 方法3: 替换对象属性中的值（如 name: "xxx", description: "xxx"）
				// 使用正则确保只替换属性值，不替换其他地方
				const propPatterns = [
					{ regex: new RegExp(`(name:\s*["'])${this.escapeRegex(original)}(["'])`, 'g'), replacer: `$1${translated}$2` },
					{ regex: new RegExp(`(description:\s*["'])${this.escapeRegex(original)}(["'])`, 'g'), replacer: `$1${translated}$2` },
					{ regex: new RegExp(`(title:\s*["'])${this.escapeRegex(original)}(["'])`, 'g'), replacer: `$1${translated}$2` },
					{ regex: new RegExp(`(label:\s*["'])${this.escapeRegex(original)}(["'])`, 'g'), replacer: `$1${translated}$2` },
					{ regex: new RegExp(`(placeholder:\s*["'])${this.escapeRegex(original)}(["'])`, 'g'), replacer: `$1${translated}$2` },
					{ regex: new RegExp(`(heading:\s*["'])${this.escapeRegex(original)}(["'])`, 'g'), replacer: `$1${translated}$2` },
					{ regex: new RegExp(`(default_group_name:\s*["'])${this.escapeRegex(original)}(["'])`, 'g'), replacer: `$1${translated}$2` }
				];
				
				for (const { regex, replacer } of propPatterns) {
					const matches = newContent.match(regex);
					if (matches) {
						newContent = newContent.replace(regex, replacer);
						replaceCount += matches.length;
					}
				}
				
				// 方法4: 替换 option_x: "value|Label" 格式的 Label 部分
				const optionPattern = new RegExp(`(option_\\d+:\s*["'][^|]*\\|)${this.escapeRegex(original)}(["'])`, 'g');
				if (newContent.match(optionPattern)) {
					newContent = newContent.replace(optionPattern, `$1${translated}$2`);
					replaceCount++;
				}
			}
			
			console.log(`Total replacements: ${replaceCount}`);
			await adapter.write(mainJsPath, newContent);
			return true;
		} catch (e: any) {
			console.error('Failed to inject translation:', e);
			new Notice(`注入失败: ${e.message || e}`, 5000);
			return false;
		}
	}

	// 辅助方法：转义正则特殊字符
	escapeRegex(string: string): string {
		return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	// 重载插件（无需重启 Obsidian）
	async reloadPlugin(pluginId: string): Promise<boolean> {
		try {
			const plugins = (this.app as any).plugins;
			
			// 如果插件已启用，先禁用它
			if (plugins.enabledPlugins.has(pluginId)) {
				await plugins.disablePlugin(pluginId);
			}
			
			// 重新启用插件
			await plugins.enablePlugin(pluginId);
			
			return true;
		} catch (e: any) {
			console.error('Failed to reload plugin:', e);
			return false;
		}
	}

	// 恢复原始文件
	async restoreOriginal(pluginPath: string, pluginId: string): Promise<boolean> {
		const mainJsPath = normalizePath(`${pluginPath}/main.js`);
		const backupPath = normalizePath(`${pluginPath}/main.js.backup`);
		
		try {
			const adapter = this.app.vault.adapter;
			
			if (await adapter.exists(backupPath)) {
				const backupContent = await adapter.read(backupPath);
				await adapter.write(mainJsPath, backupContent);
				await adapter.remove(backupPath);
				
				// 重载插件使恢复生效
				if (this.settings.autoReload) {
					await this.reloadPlugin(pluginId);
				}
				
				return true;
			}
			
			return false;
		} catch (e) {
			console.error('Failed to restore:', e);
			return false;
		}
	}

	// 测试连接
	async testConnection(): Promise<{success: boolean, message: string}> {
		if (this.settings.translateService === 'ollama') {
			try {
				const response = await fetch(`${this.settings.ollamaUrl}/api/tags`);
				if (response.ok) {
					const data = await response.json();
					const models = data.models?.map((m: any) => m.name).join(', ') || 'unknown';
					return { success: true, message: `Ollama 已连接，可用模型: ${models}` };
				}
				return { success: false, message: `HTTP ${response.status}` };
			} catch (e: any) {
				return { success: false, message: e.message };
			}
		} else {
			try {
				const response = await fetch(`${this.settings.apiUrl}/models`, {
					headers: { 'Authorization': `Bearer ${this.settings.apiKey}` }
				});
				if (response.ok) {
					return { success: true, message: 'API 连接成功' };
				}
				const error = await response.text();
				return { success: false, message: error };
			} catch (e: any) {
				return { success: false, message: e.message };
			}
		}
	}
}

// 设置面板
class TranslatorSettingTab extends PluginSettingTab {
	plugin: PluginTranslator;

	constructor(app: App, plugin: PluginTranslator) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('h2', { text: 'Plugin Translator 设置' });

		// 翻译服务选择
		new Setting(containerEl)
			.setName('翻译服务')
			.setDesc('选择使用的翻译服务')
			.addDropdown(dropdown => dropdown
				.addOption('ollama', 'Ollama (本地模型)')
				.addOption('openai', 'OpenAI API (在线服务)')
				.setValue(this.plugin.settings.translateService)
				.onChange(async (value) => {
					this.plugin.settings.translateService = value as 'ollama' | 'openai';
					await this.plugin.saveSettings();
					this.display(); // 刷新界面
				}));

		// Ollama 设置
		if (this.plugin.settings.translateService === 'ollama') {
			containerEl.createEl('h3', { text: 'Ollama 设置' });
			
			new Setting(containerEl)
				.setName('Ollama 地址')
				.setDesc('本地 Ollama 服务的地址')
				.addText(text => text
					.setPlaceholder('http://localhost:11434')
					.setValue(this.plugin.settings.ollamaUrl)
					.onChange(async (value) => {
						this.plugin.settings.ollamaUrl = value.trim() || 'http://localhost:11434';
						await this.plugin.saveSettings();
					}));

			new Setting(containerEl)
				.setName('模型名称')
				.setDesc('用于翻译的 Ollama 模型')
				.addText(text => text
					.setPlaceholder('qwen2.5:7b')
					.setValue(this.plugin.settings.ollamaModel)
					.onChange(async (value) => {
						this.plugin.settings.ollamaModel = value.trim() || 'qwen2.5:7b';
						await this.plugin.saveSettings();
					}));
		}

		// OpenAI API 设置
		if (this.plugin.settings.translateService === 'openai') {
			containerEl.createEl('h3', { text: 'API 设置' });
			
			new Setting(containerEl)
				.setName('API 地址')
				.setDesc('OpenAI 兼容的 API 地址')
				.addText(text => text
					.setPlaceholder('https://api.openai.com/v1')
					.setValue(this.plugin.settings.apiUrl)
					.onChange(async (value) => {
						this.plugin.settings.apiUrl = value.trim() || 'https://api.openai.com/v1';
						await this.plugin.saveSettings();
					}));

			new Setting(containerEl)
				.setName('API Key')
				.setDesc('你的 API 密钥')
				.addText(text => {
					text.inputEl.type = 'password';
					text.setPlaceholder('sk-...')
						.setValue(this.plugin.settings.apiKey)
						.onChange(async (value) => {
							this.plugin.settings.apiKey = value.trim();
							await this.plugin.saveSettings();
						});
				});

			new Setting(containerEl)
				.setName('模型')
				.setDesc('使用的模型名称')
				.addText(text => text
					.setPlaceholder('gpt-3.5-turbo')
					.setValue(this.plugin.settings.apiModel)
					.onChange(async (value) => {
						this.plugin.settings.apiModel = value.trim() || 'gpt-3.5-turbo';
						await this.plugin.saveSettings();
					}));
		}

		// 通用设置
		containerEl.createEl('h3', { text: '通用设置' });

		new Setting(containerEl)
			.setName('目标语言')
			.setDesc('翻译成哪种语言')
			.addDropdown(dropdown => dropdown
				.addOption('zh-CN', '简体中文')
				.addOption('zh-TW', '繁体中文')
				.addOption('ja', '日语')
				.addOption('ko', '韩语')
				.addOption('fr', '法语')
				.addOption('de', '德语')
				.addOption('es', '西班牙语')
				.setValue(this.plugin.settings.targetLang)
				.onChange(async (value) => {
					this.plugin.settings.targetLang = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('批量翻译数量')
			.setDesc('每次翻译多少条文本（API 建议 10-20，本地模型建议 5-10）')
			.addSlider(slider => slider
				.setLimits(1, 30, 1)
				.setValue(this.plugin.settings.batchSize)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.batchSize = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('自动备份')
			.setDesc('翻译前自动备份原始文件')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.autoBackup)
				.onChange(async (value) => {
					this.plugin.settings.autoBackup = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('自动重载插件')
			.setDesc('翻译后自动重载插件（无需重启 Obsidian）')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.autoReload)
				.onChange(async (value) => {
					this.plugin.settings.autoReload = value;
					await this.plugin.saveSettings();
				}));

		// 测试连接按钮
		new Setting(containerEl)
			.addButton(button => button
				.setButtonText('测试连接')
				.onClick(async () => {
					button.setButtonText('测试中...');
					const result = await this.plugin.testConnection();
					if (result.success) {
						new Notice(`✅ ${result.message}`, 5000);
					} else {
						new Notice(`❌ ${result.message}`, 5000);
					}
					button.setButtonText('测试连接');
				}));
	}
}

// 翻译器主界面
class TranslatorModal extends Modal {
	plugin: PluginTranslator;
	plugins: PluginInfo[] = [];
	currentPlugin: PluginInfo | null = null;
	translations: Map<string, string> = new Map();

	constructor(app: App, plugin: PluginTranslator) {
		super(app);
		this.plugin = plugin;
	}

	async onOpen() {
		const { contentEl } = this;
		contentEl.addClass('plugin-translator-modal');
		
		contentEl.createEl('h2', { text: '🔌 Plugin Translator' });
		
		const statusEl = contentEl.createEl('div', { cls: 'translator-status' });
		statusEl.createEl('span', { text: '正在加载插件列表...' });

		this.plugins = await this.plugin.getInstalledPlugins();
		statusEl.empty();
		
		// 显示连接状态
		const connectionResult = await this.plugin.testConnection();
		const serviceName = this.plugin.settings.translateService === 'ollama' 
			? `Ollama (${this.plugin.settings.ollamaModel})` 
			: `API (${this.plugin.settings.apiModel})`;
		
		statusEl.createEl('span', { 
			text: connectionResult.success 
				? `✅ ${serviceName} 已连接` 
				: `❌ ${serviceName} 未连接`,
			cls: connectionResult.success ? 'status-ok' : 'status-error'
		});

		const listEl = contentEl.createEl('div', { cls: 'plugin-list' });
		
		if (this.plugins.length === 0) {
			listEl.createEl('div', { 
				text: '没有找到第三方插件',
				cls: 'empty-state'
			});
			return;
		}

		// 表头
		const headerEl = listEl.createEl('div', { cls: 'plugin-item header' });
		headerEl.createEl('span', { text: '插件名称', cls: 'col-name' });
		headerEl.createEl('span', { text: '版本', cls: 'col-version' });
		headerEl.createEl('span', { text: '状态', cls: 'col-status' });
		headerEl.createEl('span', { text: '操作', cls: 'col-action' });

		// 插件项
		for (const plugin of this.plugins) {
			this.renderPluginItem(listEl, plugin);
		}

		const tipsEl = contentEl.createEl('div', { cls: 'translator-tips' });
		tipsEl.createEl('p', { 
			text: this.plugin.settings.autoReload 
				? '💡 提示：翻译后会自动重载插件，无需重启 Obsidian。' 
				: '💡 提示：翻译后需要重启对应插件或 Obsidian 才能生效。建议在设置中开启「自动重载插件」。'
		});
	}

	renderPluginItem(container: HTMLElement, plugin: PluginInfo) {
		const itemEl = container.createEl('div', { cls: 'plugin-item' });
		
		const nameEl = itemEl.createEl('div', { cls: 'col-name' });
		nameEl.createEl('strong', { text: plugin.name });
		if (plugin.description) {
			nameEl.createEl('small', { text: plugin.description });
		}
		
		itemEl.createEl('span', { text: plugin.version, cls: 'col-version' });
		
		const statusEl = itemEl.createEl('span', { 
			text: plugin.isTranslated ? '已翻译' : '未翻译',
			cls: `col-status ${plugin.isTranslated ? 'translated' : ''}`
		});
		
		const actionEl = itemEl.createEl('div', { cls: 'col-action' });
		
		if (plugin.isTranslated) {
			new ButtonComponent(actionEl)
				.setButtonText('恢复')
				.setClass('mod-warning')
				.onClick(async () => {
					new Notice(`正在恢复 ${plugin.name}...`);
					const success = await this.plugin.restoreOriginal(plugin.path, plugin.id);
					if (success) {
						new Notice(`✅ ${plugin.name} 已恢复原版本${this.plugin.settings.autoReload ? '（已自动重载）' : ''}`);
						plugin.isTranslated = false;
						statusEl.textContent = '未翻译';
						statusEl.removeClass('translated');
						this.renderPluginItem(container, plugin);
						itemEl.remove();
					} else {
						new Notice('❌ 恢复失败');
					}
				});
		} else {
			new ButtonComponent(actionEl)
				.setButtonText('翻译')
				.setClass('mod-cta')
				.onClick(async () => {
					await this.translatePlugin(plugin, statusEl);
				});
		}
	}

	async translatePlugin(plugin: PluginInfo, statusEl: HTMLElement) {
		const button = document.activeElement as HTMLButtonElement;
		if (button) {
			button.disabled = true;
			button.textContent = '提取中...';
		}

		new Notice(`📦 正在分析 ${plugin.name}...`);
		
		const items = await this.plugin.extractTranslatableText(plugin.path);
		
		if (items.length === 0) {
			new Notice('没有找到可翻译的文本');
			if (button) {
				button.disabled = false;
				button.textContent = '翻译';
			}
			return;
		}

		new Notice(`📝 找到 ${items.length} 条文本，开始翻译...`);
		
		if (button) {
			button.textContent = '翻译中...';
		}
		
		const texts = items.map(i => i.original);
		const translations = await this.plugin.translateWithAI(texts);
		
		const translationMap = new Map<string, string>();
		for (let i = 0; i < items.length; i++) {
			if (translations[i] && translations[i] !== items[i].original) {
				translationMap.set(items[i].original, translations[i]);
			}
		}
		
		new Notice(`💉 正在注入翻译...`);
		
		const success = await this.plugin.injectTranslation(plugin.path, translationMap);
		
		if (success) {
			// 自动重载插件
			if (this.plugin.settings.autoReload && plugin.isEnabled) {
				new Notice(`🔄 正在重载 ${plugin.name}...`);
				const reloadSuccess = await this.plugin.reloadPlugin(plugin.id);
				if (reloadSuccess) {
					new Notice(`✅ ${plugin.name} 翻译完成！插件已自动重载`, 5000);
				} else {
					new Notice(`✅ ${plugin.name} 翻译完成！请手动重启 Obsidian`, 5000);
				}
			} else {
				new Notice(`✅ ${plugin.name} 翻译完成！${plugin.isEnabled ? '请在设置中开启「自动重载插件」' : '请重启 Obsidian'}`, 5000);
			}
			
			plugin.isTranslated = true;
			statusEl.textContent = '已翻译';
			statusEl.addClass('translated');
			
			// 刷新按钮状态
			const actionEl = button?.parentElement;
			if (actionEl && button) {
				button.remove();
				new ButtonComponent(actionEl)
					.setButtonText('恢复')
					.setClass('mod-warning')
					.onClick(async () => {
						new Notice(`正在恢复 ${plugin.name}...`);
						const success = await this.plugin.restoreOriginal(plugin.path, plugin.id);
						if (success) {
							new Notice(`✅ ${plugin.name} 已恢复原版本`);
							plugin.isTranslated = false;
							statusEl.textContent = '未翻译';
							statusEl.removeClass('translated');
						} else {
							new Notice('❌ 恢复失败');
						}
					});
			}
		} else {
			new Notice('❌ 翻译注入失败');
			if (button) {
				button.disabled = false;
				button.textContent = '翻译';
			}
		}
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}
