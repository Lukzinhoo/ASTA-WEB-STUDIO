
"use strict";

// ==========================================
// ASTA WEB STUDIO
// CONFIGURAÇÕES DO QG DOS TOUROS NEGROS
// ==========================================

(() => {
  const $ = (id) => document.getElementById(id);

  let avatar = "";
  let ultimaQuantidade = null;

  // ========================================
  // COMUNICAÇÃO COM O SERVIDOR
  // ========================================

  const api = async (
    url,
    method = "GET",
    data
  ) => {
    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: data
        ? { "Content-Type": "application/json" }
        : {},
      body: data
        ? JSON.stringify(data)
        : undefined
    });

    const json = await response
      .json()
      .catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        json.error || `Erro ${response.status}`
      );
    }

    return json;
  };

  // ========================================
  // MENSAGENS DE CONFIRMAÇÃO
  // ========================================

  const feedback = (
    id,
    message,
    error = false
  ) => {
    const element = $(id);

    if (element) {
      element.textContent = message;
      element.style.color = error
        ? "#ff6979"
        : "#55d99a";
    }
  };

  // ========================================
  // ATUALIZAR PERFIL
  // ========================================

  function atualizarPerfil(settings) {
    const name =
      settings.display_name ||
      settings.username ||
      "Administrador";

    if ($("profile-name")) {
      $("profile-name").textContent = name;
    }

    document
      .querySelectorAll(".profile-avatar img")
      .forEach((img) => {
        img.src =
          settings.avatar ||
          "assets/touros-negros.png";
      });
  }

  // ========================================
  // APARÊNCIA DO PAINEL
  // ========================================

  function aplicarPreferencias(settings) {
    document.body.classList.toggle(
      "settings-purple",
      settings.accent === "purple"
    );
  }

  // ========================================
  // CARREGAR CONFIGURAÇÕES
  // ========================================

  async function carregar() {
    try {
      const { settings: s } = await api(
        "/api/admin/settings"
      );

      $("settings-username").value =
        s.username || "";

      $("settings-display-name").value =
        s.display_name || "";

      $("settings-site-name").value =
        s.site_name || "ASTA WEB STUDIO";

      $("settings-email").value =
        s.contact_email || "";

      $("settings-whatsapp").value =
        s.whatsapp || "";

      $("settings-instagram").value =
        s.instagram || "";

      $("settings-github").value =
        s.github || "";

      $("settings-notifications").checked =
        Boolean(s.notifications);

      $("settings-accent").value =
        s.accent || "red";

      avatar = s.avatar || "";

      $("settings-avatar-preview").src =
        avatar || "assets/touros-negros.png";

      atualizarPerfil(s);
      aplicarPreferencias(s);

      if (s.notifications) {
        const stats = await api(
          "/api/admin/overview"
        );

        const count =
          Number(stats.messages) || 0;

        if (
          ultimaQuantidade !== null &&
          count > ultimaQuantidade
        ) {
          feedback(
            "settings-preferences-feedback",
            `Você tem ${count} mensagens não lidas.`
          );
        }

        ultimaQuantidade = count;
      }
    } catch (error) {
      if (
        !String(error.message).includes("401")
      ) {
        feedback(
          "settings-profile-feedback",
          error.message,
          true
        );
      }
    }
  }

  // ========================================
  // SALVAR CONFIGURAÇÕES
  // ========================================

  async function salvar(
    form,
    url,
    data,
    feedbackId,
    after
  ) {
    const button = form.querySelector(
      'button[type="submit"]'
    );

    button.disabled = true;

    try {
      const result = await api(
        url,
        "PUT",
        data
      );

      feedback(
        feedbackId,
        "Alterações salvas com sucesso!"
      );

      if (after) {
        after(result);
      }
    } catch (error) {
      feedback(
        feedbackId,
        error.message,
        true
      );
    } finally {
      button.disabled = false;
    }
  }

  // ========================================
  // INICIALIZAÇÃO
  // ========================================

  document.addEventListener(
    "DOMContentLoaded",
    () => {

      // CARREGAR AO ABRIR CONFIGURAÇÕES

      document
        .querySelector('[data-view="settings"]')
        ?.addEventListener(
          "click",
          carregar
        );

      // ====================================
      // ALTERAR FOTO DE PERFIL
      // ====================================

      $("settings-avatar-file")
        ?.addEventListener(
          "change",
          async (event) => {
            const file =
              event.target.files?.[0];

            if (!file) return;

            if (
              ![
                "image/png",
                "image/jpeg",
                "image/webp"
              ].includes(file.type) ||
              file.size > 5 * 1024 * 1024
            ) {
              return feedback(
                "settings-profile-feedback",
                "Escolha PNG, JPG ou WebP até 5 MB.",
                true
              );
            }

            try {
              const response = await fetch(
                "/api/admin/upload-image",
                {
                  method: "POST",
                  credentials: "same-origin",
                  headers: {
                    "Content-Type": file.type
                  },
                  body: file
                }
              );

              const result =
                await response.json();

              if (!response.ok) {
                throw new Error(
                  result.error ||
                  "Falha ao enviar foto."
                );
              }

              avatar = result.image;

              $("settings-avatar-preview").src =
                avatar;

              feedback(
                "settings-profile-feedback",
                "Foto enviada. Clique em Salvar perfil para confirmar."
              );
            } catch (error) {
              feedback(
                "settings-profile-feedback",
                error.message,
                true
              );
            }
          }
        );

      // ====================================
      // SALVAR PERFIL
      // ====================================

      $("settings-profile-form")
        ?.addEventListener(
          "submit",
          (event) => {
            event.preventDefault();

            salvar(
              event.target,
              "/api/admin/settings/profile",
              {
                username:
                  $("settings-username")
                    .value.trim(),

                display_name:
                  $("settings-display-name")
                    .value.trim(),

                avatar
              },
              "settings-profile-feedback",
              (result) => {
                atualizarPerfil(result);
              }
            );
          }
        );

      // ====================================
      // ALTERAR SENHA
      // ====================================

      $("settings-password-form")
        ?.addEventListener(
          "submit",
          (event) => {
            event.preventDefault();

            const password =
              $("settings-new-password").value;

            if (
              password !==
              $("settings-confirm-password").value
            ) {
              return feedback(
                "settings-password-feedback",
                "As senhas não coincidem.",
                true
              );
            }

            salvar(
              event.target,
              "/api/admin/settings/password",
              {
                current_password:
                  $("settings-current-password")
                    .value,

                new_password: password
              },
              "settings-password-feedback",
              () => event.target.reset()
            );
          }
        );

      // ====================================
      // INFORMAÇÕES DO SITE
      // ====================================

      $("settings-site-form")
        ?.addEventListener(
          "submit",
          (event) => {
            event.preventDefault();

            salvar(
              event.target,
              "/api/admin/settings/site",
              {
                site_name:
                  $("settings-site-name")
                    .value.trim(),

                contact_email:
                  $("settings-email")
                    .value.trim(),

                whatsapp:
                  $("settings-whatsapp")
                    .value.trim(),

                instagram:
                  $("settings-instagram")
                    .value.trim(),

                github:
                  $("settings-github")
                    .value.trim()
              },
              "settings-site-feedback"
            );
          }
        );

      // ====================================
      // PREFERÊNCIAS
      // ====================================

      $("settings-preferences-form")
        ?.addEventListener(
          "submit",
          (event) => {
            event.preventDefault();

            const data = {
              notifications:
                $("settings-notifications")
                  .checked,

              accent:
                $("settings-accent").value
            };

            salvar(
              event.target,
              "/api/admin/settings/preferences",
              data,
              "settings-preferences-feedback",
              () => {
                aplicarPreferencias(data);
              }
            );
          }
        );

      // ====================================
      // RECARREGAR APÓS LOGIN
      // ====================================

      const observer =
        new MutationObserver(() => {
          if (
            !$("admin-panel").hidden
          ) {
            carregar();
          }
        });

      if ($("admin-panel")) {
        observer.observe(
          $("admin-panel"),
          {
            attributes: true,
            attributeFilter: ["hidden"]
          }
        );
      }
    }
  );
})();

