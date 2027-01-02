# 图像创作常见问题

排查选图、草稿保存、图片和视频导出、实况照片保存及发布问题。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/image-creation-faq)

## 选图后一直加载、图片保存失败或视频导出后没有声音，怎么排查？

请先确认问题出现在哪一步。例如，成品图已存入相册，但仍提示“保存失败”，请检查草稿是否保存成功。预览时有声音，保存后没有声音，请检查导出文件中是否包含音轨。

## 复制给 Agent

在 AI 助手中打开小工具源码所在的项目，复制以下口令并发送给 AI 助手。建议一并提供手机型号、操作步骤和报错截图。

```prompt
从 https://fe-video-qc.xhscdn.com/fe-platform-file/104101b8329an41efk406cjaj7oo000000000031crhr28 下载并解压小工具图像创作 Skill。读取 minitool-image-creation/SKILL.md、references/platform.md 和 references/composition.md。下载失败时，提示我提供完整 ZIP。
请根据图像创作 Skill 检查当前小红书小工具，优先排查我反馈的问题。分别检查选材、编辑合成、草稿保存、保存到相册和发笔记。草稿保存失败时，检查原图大小、编码后占用和剩余空间。批量保存时逐项检查结果。视频和实况照片需核对导出后的画面、声音和时长。
保留已有功能和页面样式，修复后用原场景复测，输出可上传的源码 ZIP，列出已验证和待真机验证的项目。不要把 Skill 文件打进代码包，不要送审或发布。
```

[下载图像创作 Skill](https://fe-video-qc.xhscdn.com/fe-platform-file/104101b8329an41efk406cjaj7oo000000000031crhr28)

修复后，请在小工具上传页上传新的代码包，扫码预览。用之前出错的素材再试一次，确认草稿能重新打开、相册里的成品能正常播放、发布页带入的素材完整。
