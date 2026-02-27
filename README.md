# 🌐 Translator+ (译+)

一键翻译 Obsidian 第三方插件界面，支持本地 Ollama 模型和 OpenAI API。

## ✨ 特性

- 🚀 **一键翻译** - 无需手动提取文本，自动扫描并翻译
- 🤖 **双引擎支持** - 支持本地 Ollama (免费) 和 OpenAI API (高质量)
- 🔄 **自动重载** - 翻译后自动重载插件，无需重启 Obsidian
- 🛡️ **安全备份** - 自动备份原文件，随时一键恢复
- 📦 **批量处理** - 支持批量翻译多个插件
- 🎯 **智能匹配** - 支持 Obsidian API、HTML 标签、对象属性等多种文本来源

## 📦 安装

### 手动安装

1. 下载 `main.js`、`manifest.json` 和 `styles.css`
2. 放入你的 Obsidian 仓库目录：`.obsidian/plugins/translator-plus/`
3. 在 Obsidian 设置中启用插件

### BRAT 安装

1. 安装 BRAT 插件
2. 运行命令："Add a beta plugin for testing"
3. 输入 GitHub 地址

## 🚀 使用方法

### 1. 配置翻译引擎

设置 → Translator+ → 选择翻译服务：

#### Ollama (本地模型，免费)

- 下载并安装 [Ollama](https://ollama.com)
- 运行模型：`ollama run qwen2.5:7b` (或其他模型)
- 在插件设置中填入地址和模型名

#### OpenAI API (在线服务)

- 填入 API 地址 (如 `https://api.openai.com/v1`)
- 填入 API Key
- 选择模型 (如 `gpt-3.5-turbo`)

### 2. 翻译插件

1. 点击侧边栏 🌐 图标打开 Translator+
2. 选择要翻译的插件
3. 点击「翻译」按钮
4. 等待翻译完成，插件自动重载

### 3. 恢复原版本

如需恢复英文原版，点击「恢复」按钮即可。

## ⚙️ 设置选项

| 选项 | 说明 | 默认值 |
|------|------|--------|
| 翻译服务 | Ollama 或 OpenAI API | Ollama |
| 目标语言 | 简体中文、繁体中文、日语等 | 简体中文 |
| 批量翻译数量 | 每次翻译的文本条数 | 10 |
| 自动备份 | 翻译前自动备份原文件 | 开启 |
| 自动重载 | 翻译后自动重载插件 | 开启 |

## ⚠️ 注意事项

1. 翻译前会自动备份原文件
2. 翻译后插件会自动重载（无需重启 Obsidian）
3. 如遇问题可点击「恢复」还原
4. 部分动态生成的文本可能无法翻译

## 📄 许可证

MIT License

## 🙏 鸣谢

- [Obsidian](https://obsidian.md)
- [Ollama](https://ollama.com)
