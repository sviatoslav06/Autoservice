import { config } from './config/env';
import { app } from './app';

app.listen(config.port, () => {
  console.log(`🚀 Сервер запущено на http://localhost:${config.port}`);
});
