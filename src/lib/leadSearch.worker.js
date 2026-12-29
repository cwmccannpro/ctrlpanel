import { searchOverture } from './overtureSearch.js';
self.onmessage = async ({data}) => {
  try {
    await searchOverture(data,progress => self.postMessage(progress));
    self.postMessage({done:true});
  } catch (error) {self.postMessage({error:error.message || 'Could not load Overture places.'});}
};
