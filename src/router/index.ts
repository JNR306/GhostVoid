import { createRouter, createWebHistory } from "vue-router";
import { useAuth } from "../composables/useAuth";
import LoginView from "../views/LoginView.vue";
import DashboardView from "../views/DashboardView.vue";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/login",
      name: "login",
      component: LoginView,
    },
    {
      path: "/",
      name: "dashboard",
      component: DashboardView,
      meta: { requiresAuth: true },
    },
    {
      path: "/:pathMatch(.*)*",
      redirect: "/",
    },
  ],
});

router.beforeEach(async (to) => {
  const { authed, pin, login, extractHashPin } = useAuth();

  const hashPin = extractHashPin();
  if (hashPin) {
    await login(hashPin);
  } else if (!authed.value && pin.value) {
    await login(pin.value);
  }

  if (to.meta.requiresAuth && !authed.value) {
    return { name: "login" };
  }
  if (to.name === "login" && authed.value) {
    return { name: "dashboard" };
  }
});

export default router;
