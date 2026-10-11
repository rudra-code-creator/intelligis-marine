export const THEME_STORAGE_KEY = 'ig-theme'

/** Runs before first paint so the saved theme never flashes. */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t!=='light'&&t!=='dark')t='dark';var d=document.documentElement;d.dataset.theme=t;d.style.colorScheme=t}catch(e){}})()`
