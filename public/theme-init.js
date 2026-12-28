(function () {
  try {
    var theme = localStorage.getItem('statista.theme') === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  } catch (e) { /* storage unavailable */ }
})();
