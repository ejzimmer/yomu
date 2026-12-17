import { readJimakuApiKey, saveJimakuApiKey } from '../settings.ts';

const form = document.querySelector('form')!;
const apiKeyInput = document.querySelector<HTMLInputElement>('#api-key')!;
const savedMessage = document.querySelector<HTMLOutputElement>('.saved')!;

apiKeyInput.value = await readJimakuApiKey();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await saveJimakuApiKey(apiKeyInput.value);
  savedMessage.hidden = false;
});

apiKeyInput.addEventListener('input', () => {
  savedMessage.hidden = true;
});
