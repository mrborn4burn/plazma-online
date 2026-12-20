# Дизайн-инструменты Plazma-Online

В проекте используются зафиксированные версии 18 навыков. Их исходные пути и SHA-256 записаны в [design-skills.lock.json](design-skills.lock.json). Проверка и установка работают только в этой папке, независимо от приложения.

- [Impeccable](https://github.com/pbakaus/impeccable) для визуальной иерархии кабинета и проверки интерфейса.
- [Taste Skill](https://github.com/Leonxlnx/taste-skill) для композиции и типографики.
- [Unslop](https://github.com/heydamir/unslop), Damir Sokolovsky, CC BY 4.0. Исходники навыка без изменений.
- [Emil Kowalski](https://github.com/emilkowalski/skills), 14 навыков для мобильного интерфейса, отклика и анимации.
- [Medusa](https://github.com/medusajs/medusa-agent-skills) для представления товаров.

Для восстановления нужны Codex с системным skill-installer, Python 3, Node.js 22 и доступ к GitHub и npm.

```sh
python3 .agents/design_skills.py --install
npm ci --prefix .agents --ignore-scripts --no-audit --no-fund
python3 .agents/design_skills.py --check
```

Поставляемые авторами файлы навыков и платформенный движок не входят в Git и сборку сайта. Лицензии и уведомления находятся в notices. Для локальной проверки достаточно последней команды. При первом запуске Impeccable его скрипт может скачать движок для текущей платформы.
