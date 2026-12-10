const button = document.querySelector("#copy-credentials");

if (button && navigator.clipboard) {
  button.hidden = false;
  button.addEventListener("click", async () => {
    const login = document.querySelector("#issued-login").textContent;
    const password = document.querySelector("#issued-password").textContent;
    const feedback = document.querySelector("#copy-feedback");
    try {
      await navigator.clipboard.writeText(`Логин: ${login}\nВременный пароль: ${password}`);
      feedback.textContent = "Данные скопированы.";
    } catch {
      feedback.textContent = "Выделите логин и пароль и скопируйте их вручную.";
    }
  });
}

const sex = document.querySelector("#id_sex");
const military = document.querySelector("#id_military_required");

if (sex && military) {
  function syncMilitary() {
    const applies = sex.value === "M";
    military.disabled = !applies;
    military.required = applies;
    military.closest(".field").hidden = !applies;
  }
  sex.addEventListener("change", syncMilitary);
  syncMilitary();
}
