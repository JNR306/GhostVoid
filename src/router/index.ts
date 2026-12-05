import { createRouter, createWebHistory } from "vue-router";
import { useAuth } from "../composables/useAuth";
import LoginView from "../views/LoginView.vue";
import DashboardView from "../views/DashboardView.vue";
import StartWaitingView from "../views/StartWaitingView.vue";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/login",
      name: "login",
      component: LoginView,
    },
    {
      path: "/waiting",
      name: "waiting",
      component: StartWaitingView,
      meta: { requiresAuth: true },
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
  const { authed, pin, login, extractHashPin, isAdmin, locked } = useAuth();

  const hashPin = extractHashPin();
  if (hashPin) {
    await login(hashPin);
  } else if (!authed.value && pin.value) {
    await login(pin.value);
  }

  if (to.meta.requiresAuth && !authed.value) {
    return { name: "login" };
  }

  if (authed.value) {
    const waitingRequired = !isAdmin.value && locked.value;

    if (to.name === "login") {
      return { name: waitingRequired ? "waiting" : "dashboard" };
    }

    if (to.name === "waiting") {
      return waitingRequired ? true : { name: "dashboard" };
    }

    if (waitingRequired) {
      return { name: "waiting" };
    }
  }
});

export default router;
