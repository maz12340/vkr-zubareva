const button = document.querySelector("#copy-credentials");

if (button && navigator.clipboard) {
  button.hidden = false;
  button.addEventListener("click", async () => {
    const url = document.querySelector("#issued-url").textContent;
    const login = document.querySelector("#issued-login").textContent;
    const password = document.querySelector("#issued-password").textContent;
    const feedback = document.querySelector("#copy-feedback");
    try {
      await navigator.clipboard.writeText(`Вход: ${url}\nЛогин: ${login}\nВременный пароль: ${password}`);
      feedback.textContent = "Данные скопированы.";
    } catch {
      feedback.textContent = "Выделите логин и пароль и скопируйте их вручную.";
    }
  });
}

for (const fields of document.querySelectorAll("[data-military-fields]")) {
  const sex = fields.querySelector("[name=sex]");
  const choice = fields.querySelector("[data-military-choice]");
  const military = fields.querySelector("[name=military]");
  const skip = fields.querySelector("[data-military-skip]");
  const syncMilitary = () => {
    const applies = sex.value === "M";
    military.disabled = !applies;
    military.required = applies;
    choice.hidden = !applies;
    skip.hidden = sex.value !== "F";
  };
  sex.addEventListener("change", syncMilitary);
  syncMilitary();
}
