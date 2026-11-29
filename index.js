require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Client, Events, GatewayIntentBits, MessageFlags, REST, Routes, SlashCommandBuilder } = require('discord.js');

const DATA_FILE = path.join(__dirname, 'data.json');
const MAX_ITEMS = 50;
const EPHEMERAL = { flags: MessageFlags.Ephemeral };

const loadData = () => {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { return { users: {} }; }
};
const saveData = (data) => fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));

const commands = [
  new SlashCommandBuilder()
    .setName('todo-add')
    .setDescription('إضافة مهمة لقائمتك الشخصية')
    .addStringOption((o) => o.setName('text').setDescription('نص المهمة').setMaxLength(200).setRequired(true)),
  new SlashCommandBuilder()
    .setName('todo-list')
    .setDescription('عرض قائمتك'),
  new SlashCommandBuilder()
    .setName('todo-done')
    .setDescription('تعليم مهمة كمنجزة')
    .addStringOption((o) => o.setName('id').setDescription('رقم المهمة').setRequired(true)),
  new SlashCommandBuilder()
    .setName('todo-remove')
    .setDescription('حذف مهمة')
    .addStringOption((o) => o.setName('id').setDescription('رقم المهمة').setRequired(true)),
].map((c) => c.toJSON());

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  console.log(`Logged in as ${c.user.tag}`);
  const rest = new REST().setToken(process.env.DISCORD_TOKEN);
  const route = process.env.GUILD_ID
    ? Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID)
    : Routes.applicationCommands(process.env.CLIENT_ID);
  await rest.put(route, { body: commands });
  console.log('Slash commands registered');
});

function handleTodo(i, data) {
  const list = (data.users[i.user.id] ??= []);
  const id = i.options.getString('id')?.trim();

  if (i.commandName === 'todo-add') {
    if (list.length >= MAX_ITEMS) return i.reply({ content: `وصلت للحد الأقصى ${MAX_ITEMS} مهمة.`, ...EPHEMERAL });
    const item = { id: crypto.randomUUID().slice(0, 8), text: i.options.getString('text', true).trim(), done: false };
    list.push(item);
    saveData(data);
    return i.reply({ content: `تمت الإضافة برقم \`${item.id}\`.`, ...EPHEMERAL });
  }

  if (i.commandName === 'todo-list') {
    if (!list.length) return i.reply({ content: 'قائمتك فاضية.', ...EPHEMERAL });
    const lines = list.map((t) => `${t.done ? '[x]' : '[ ]'} \`${t.id}\` ${t.text}`);
    return i.reply({ content: lines.join('\n').slice(0, 1900), ...EPHEMERAL });
  }

  const index = list.findIndex((t) => t.id === id);
  if (index === -1) return i.reply({ content: 'ما لقيت مهمة بهذا الرقم.', ...EPHEMERAL });

  if (i.commandName === 'todo-done') {
    list[index].done = true;
    saveData(data);
    return i.reply({ content: 'تم تعليم المهمة كمنجزة.', ...EPHEMERAL });
  }

  if (i.commandName === 'todo-remove') {
    list.splice(index, 1);
    saveData(data);
    return i.reply({ content: 'تم حذف المهمة.', ...EPHEMERAL });
  }
}

client.on(Events.InteractionCreate, async (i) => {
  if (!i.isChatInputCommand()) return;
  try {
    handleTodo(i, loadData());
  } catch (err) {
    console.error(err);
  }
});

if (!process.env.DISCORD_TOKEN) throw new Error('ضع DISCORD_TOKEN في ملف .env');
client.login(process.env.DISCORD_TOKEN);
