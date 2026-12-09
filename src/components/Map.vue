<template>
    <div ref="mapWrapperRef" class="map-wrapper shadow-2 rounded-border my-0 mx-auto relative z-1 w-full h-100 aspect-3/2 overflow-hidden" :class="{ 'hide-op-labels': !showOpLabels, 'map-locked': isFrozen, 'hide-drawings': !showDrawings && !isDrawMode, 'hide-labels': !showLabels && !isDrawMode }">
        <div id="tactical-map" class="map-container rounded-border"></div>
        <div class="map-controls left flex flex-col gap-2">
            <Button icon="ri-zoom-in-line" severity="secondary" rounded :disabled="isMaxZoom || isFrozen" size="small"
                v-tooltip.top="'Aumentar Zoom'" aria-label="Aumentar Zoom" @click="zoomIn" />
            <Button icon="ri-zoom-out-line" severity="secondary" rounded :disabled="isMinZoom || isFrozen" size="small"
                v-tooltip.top="'Diminuir Zoom'" aria-label="Diminuir Zoom" @click="zoomOut" />
            <Button icon="ri-crosshair-2-line" severity="secondary" rounded size="small" :loading="isRefreshingLocation"
                v-tooltip.top="'Atualizar Posição GPS'" aria-label="Atualizar Posição GPS" @click="refreshLocation" />
            <Button icon="ri-compass-3-line" severity="secondary" rounded size="small"
                v-tooltip.top="'Centralizar Mapa'" aria-label="Centralizar Mapa" @click="recenterMap" />
            <Button :icon="isFullscreen ? 'ri-fullscreen-exit-line' : 'ri-fullscreen-line'" severity="secondary" rounded
                size="small" v-tooltip.top="isFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia'" aria-label="Tela Cheia"
                @click="toggleFullscreen" />
            <Button :icon="isLocked ? 'ri-lock-line' : 'ri-lock-unlock-line'" :severity="isLocked ? 'warn' : 'secondary'" rounded
                size="small" v-tooltip.top="isLocked ? 'Destravar Mapa' : 'Travar Mapa (rolar a página)'"
                aria-label="Travar Mapa" :aria-pressed="isLocked" @click="isLocked = !isLocked" />
        </div>
        <div class="map-controls right flex flex-col gap-2">
            <!-- camadas visuais; a linha de alerta e "ZONA PROIBIDA" ficam sempre -->
            <Button v-if="layerOptions.length" :icon="showLayersMenu ? 'ri-stack-fill' : 'ri-stack-line'" severity="secondary" rounded size="small"
                v-tooltip.top="'Camadas do mapa'" aria-label="Camadas do mapa" aria-haspopup="dialog"
                :aria-expanded="showLayersMenu" @click="layersPopover?.toggle($event)" />
            <!-- dentro do mapa, para aparecer também na tela cheia -->
            <Popover ref="layersPopover" appendTo="self" aria-label="Camadas do mapa"
                @show="showLayersMenu = true" @hide="showLayersMenu = false">
                <div class="flex flex-col gap-3">
                    <div v-for="option in layerOptions" :key="option.id" class="flex items-center justify-between gap-4">
                        <label :for="option.id" class="text-sm text-exd-text">{{ option.label }}</label>
                        <ToggleSwitch :inputId="option.id" v-model="option.model.value" />
                    </div>
                </div>
            </Popover>
            <Button v-if="authStore.canManage || can('map.manage')" :icon="showAdminTools ? 'ri-settings-3-fill' : 'ri-settings-3-line'"
                :severity="isDrawMode || isSimulating ? 'warn' : 'secondary'" rounded size="small"
                v-tooltip.top="showAdminTools ? 'Ocultar Ferramentas' : 'Ferramentas de Administração'"
                aria-label="Ferramentas de Administração" :aria-expanded="showAdminTools"
                @click="showAdminTools = !showAdminTools" />
            <template v-if="showAdminTools">
                <template v-if="!isGlobal">
                    <Button v-if="authStore.canManage" icon="ri-download-2-line" severity="secondary" rounded size="small"
                        :loading="isDownloading" v-tooltip.top="'Baixar Mapa'" aria-label="Baixar Mapa"
                        @click="downloadMap" />
                    <Button v-if="can('map.manage')" :icon="isSimulating ? 'ri-walk-fill' : 'ri-walk-line'"
                        :severity="isSimulating ? 'warn' : 'secondary'" rounded size="small"
                        v-tooltip.top="isSimulating ? 'Parar Simulação GPS' : 'Simular Movimento GPS na Arena'"
                        aria-label="Simular GPS" @click="toggleSimulation" />
                    <Button v-if="can('map.manage')" :icon="isDrawMode ? 'ri-pencil-fill' : 'ri-pencil-line'"
                        :severity="isDrawMode ? 'warn' : 'secondary'" rounded size="small"
                        v-tooltip.top="isDrawMode ? 'Salvar e Sair da Edição' : 'Editar Áreas do Mapa'"
                        aria-label="Modo Edição" @click="isDrawMode = !isDrawMode" />
                </template>
                <Button v-if="can('map.manage')" :icon="isGlobal ? 'ri-earth-fill' : 'ri-earth-line'"
                    :severity="isGlobal ? 'info' : 'secondary'" rounded size="small" :loading="isTogglingGlobal"
                    v-tooltip.top="isGlobal ? 'Mapa Tático' : 'Mapa Global'" aria-label="Alternar Mapa"
                    @click="toggleGlobalMap" />
            </template>
            <template v-if="isTransmitting">
                <div class="relative">
                    <Button icon="ri-chat-4-line" severity="secondary" rounded size="small"
                        v-tooltip.top="'Chat Tático em Tempo Real'" aria-label="Chat Tático" @click="toggleChatDrawer"
                        :disabled="isDead || isMedic" />
                    <span v-if="unreadChatCount > 0"
                        class="flex items-center justify-center rounded-[50%] bg-red-500 text-white font-bold text-xs shadow-2 absolute -top-1 -right-1 w-4.5 h-4.5 pointer-events-none z-10 text-[8px]!">
                        {{ unreadChatCount > 5 ? '5+' : unreadChatCount }}
                    </span>
                </div>
                <Button :icon="isMedic ? 'ri-first-aid-kit-fill' : 'ri-first-aid-kit-line'"
                    :severity="isMedic ? 'danger' : 'secondary'" rounded size="small"
                    v-tooltip.top="isMedic ? 'Remover Sinal de Médico' : 'Solicitar Médico'" aria-label="Status Médico"
                    @click="toggleMedicStatus" />
                <Button :icon="isDead ? 'ri-skull-fill' : 'ri-skull-line'" :severity="isDead ? 'contrast' : 'secondary'"
                    rounded size="small"
                    v-tooltip.top="isDead ? 'Remover Status de Morto (KIA)' : 'Marcar como Morto (KIA)'"
                    aria-label="Status Morto" @click="toggleDeadStatus" />
            </template>
            <Button :icon="isTransmitting ? 'ri-radar-fill' : 'ri-radar-line'"
                :severity="isTransmitting ? 'success' : 'secondary'" rounded size="small" :loading="isStartingLocation"
                v-tooltip.top="isTransmitting ? 'Parar Transmissão' : 'Transmitir Localização'"
                :aria-label="isTransmitting ? 'Parar Transmissão' : 'Transmitir Localização'"
                @click="toggleLocationTransmission" />
        </div>

        <MapAreaEditor v-if="mapInstance && areaLayer" v-model:areas="areas" :map="mapInstance" :group="areaLayer"
            :guides="areaGuides" :editing="isDrawMode && !isGlobal && can('map.manage')" />

        <!-- Drawer de Chat Tático P2P -->
        <Drawer v-model:visible="showChatDrawer" position="right" class="tactical-chat-drawer w-92! max-w-[90vw]! border-l! border-l-(--p-gray-100)! border-0 border-none">
            <template #header>
                <div class="flex items-center gap-2">
                    <img src="/images/exd.webp" :alt="TEAM_NAME" class="w-12 h-12" />
                    <div class="flex flex-col">
                        <span class="font-bold text-gray-900 text-base uppercase tracking-wide">{{ TEAM_NAME }}</span>
                        <span class="text-xs text-gray-500 font-medium">{{
                            totalConnectedOperators.toString().padStart(2, '0')
                            }} operadores na rede</span>
                    </div>
                </div>
            </template>

            <div class="flex flex-col h-full justify-between">
                <!-- Alertas Rápidos de 1 toque (Código Q & Alertas de Campo em Grid) -->
                <div class="callouts-section flex flex-col gap-2 pb-4 border-b border-gray-100">
                    <span class="flex items-center gap-2">
                        <span class="text-sm uppercase font-bold">Código Q & Alertas Rápidos</span>
                        <span class="py-0.5 px-1 text-xxs text-(--p-red-500) bg-(--p-red-100) rounded-(--p-border-radius-sm) font-bold border border-(--p-red-200) uppercase" @click="openLink('radio-communication')">LINK</span>
                    </span>
                    <div class="grid grid-cols-[repeat(8,1fr)] gap-[0.35rem]">
                        <Button v-for="(c, idx) in quickCallouts" :key="idx" :title="c.desc" v-tooltip.top="c.desc"
                            class="text-xxs font-bold p-1 rounded-border shadow-1 text-center" outlined
                            :severity="c?.severity || 'secondary'" @click="sendChatMessage(c.text, c.isCallout)"
                            :label="c.label" />
                    </div>
                </div>
                <div v-if="peerStatusList.length > 0"
                    class="flex items-center gap-2 py-2 overflow-x-auto border-b border-b-(--p-gray-100)">
                    <div v-for="peer in peerStatusList" :key="peer.peerId"
                        class="flex items-center gap-1 shrink-0 py-[0.15rem] px-2 bg-exd-bg-muted border border-exd-border rounded-2xl" v-tooltip.top="peer.state">
                        <span class="w-1.5 h-1.5 rounded-[50%] shrink-0" :class="'status-' + peer.state"></span>
                        <span class="text-xxs font-medium">{{ peer.codename }}</span>
                    </div>
                </div>
                <!-- Feed de Mensagens -->
                <div ref="chatContainerRef" class="chat-feed flex flex-col gap-2 overflow-y-auto flex-1 py-2 pr-1">
                    <div v-if="chatMessages.length === 0"
                        class="flex flex-col items-center justify-center h-full text-gray-400 gap-2">
                        <i class="ri-radar-line text-5xl text-yellow-500"></i>
                        <span class="text-xs text-center leading-normal text-gray-500">Canal de rádio tático
                            pronto.<br>Envie um
                            alerta rápido ou mensagem para a equipe.</span>
                    </div>

                    <div v-for="msg in chatMessages" :key="msg.id">
                        <div v-if="msg.isSystem" class="flex justify-center">
                            <span class="text-xxs text-gray-400 font-medium uppercase tracking-wide">{{ msg.text
                                }}</span>
                        </div>
                        <div v-else class="chat-bubble-wrapper flex gap-2 items-start"
                            :class="{ 'justify-end': msg.isSelf }">

                            <img v-if="!msg.isSelf" :src="msg.avatar || '/images/default-avatar.png'"
                                class="w-8 h-8 rounded-[50%] border border-amber-500 shrink-0 object-cover block [outline:none]"
                                onerror="this.src='/favicon.ico'" />

                            <div class="chat-bubble flex flex-col gap-1 p-2 rounded-border max-w-72 shadow-1"
                                :class="[
                                    msg.isCallout
                                        ? 'chat-bubble-callout'
                                        : (msg.isSelf ? 'chat-bubble-self' : 'chat-bubble-incoming')
                                ]">
                                <div class="flex justify-between items-center gap-4">
                                    <span class="text-xxs font-bold"
                                        :class="msg.isCallout ? 'text-red-900' : (msg.isSelf ? 'text-amber-900' : 'text-amber-700')">
                                        {{ msg.isSelf ? 'Você' : msg.codename }}
                                    </span>
                                    <span class="text-xxs opacity-50">
                                        {{ formatTime(msg.timestamp) }}
                                    </span>
                                </div>
                                <span class="text-xs font-medium leading-tight word-break-break-word">{{ msg.text
                                    }}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Input de Mensagem -->
                <div class="chat-input-row pt-4 border-t border-gray-100">
                    <InputGroup>
                        <InputText v-model="chatInputText" placeholder="Mensagem tática..." aria-label="Mensagem tática" size="small"
                            class="tactical-chat-input" @keyup.enter="sendChatMessage()" />
                        <Button aria-label="Enviar mensagem" icon="ri-send-plane-2-line" size="small" :disabled="!chatInputText.trim()"
                            @click="sendChatMessage()" />
                    </InputGroup>
                </div>
            </div>
        </Drawer>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import dayjs from 'dayjs';
import Button from 'primevue/button';
import { useToast } from 'primevue/usetoast';
import Drawer from 'primevue/drawer';
import InputText from 'primevue/inputtext';
import InputGroup from 'primevue/inputgroup';
import Popover from 'primevue/popover';
import ToggleSwitch from 'primevue/toggleswitch';
import { useOperator } from '@/composables/useOperator';
import { useGps, getCurrentUserLocation } from '@/composables/useGps';
import { useSettingsStore } from '@/stores/settings';
import { OperatorService, type IOperator } from '@/services/operator';
import { SettingsService } from '@/services/settings';
import { TacticalPeerService, activeConnectionCount, type IPeerChatPayload } from '@/services/peer';
import L from 'leaflet';
import MapAreaEditor from '@/components/MapAreaEditor.vue';
import { MapAreaService, type IMapArea } from '@/services/mapArea';
import { clampCenter, drawArea, labelPosition, formatArea, formatLength, polygonArea, rectsOverlap, slideOffsets } from '@/functions/mapAreas';
import { toPng } from 'html-to-image';
import 'leaflet-rotate';
import { TEAM_NAME } from '@/constants/airsoft';
import { openLink } from '@/constants/navigation';

const { authStore, operator, can } = useOperator();
const settingsStore = useSettingsStore();
const gps = useGps();
const toast = useToast();
// avisos do mapa/GPS como toast (o alert() do navegador trava a tela e não segue o tema)
const notify = (detail: string) => toast.add({ severity: 'warn', summary: 'Mapa tático', detail, life: 6000 });
const mapInstance = shallowRef<L.Map | null>(null);
const gridLayerGroup = shallowRef<L.LayerGroup | null>(null);
const polylinesLayerGroup = shallowRef<L.LayerGroup | null>(null);
const operatorsLayerGroup = shallowRef<L.LayerGroup | null>(null);
const operatorMarkers = new Map<string, L.Marker>();
const initialBounds = shallowRef<L.LatLngBounds | null>(null);
const initialZoom = ref<number | null>(null);
const mapWrapperRef = ref<HTMLElement | null>(null);
const isFullscreen = ref(false);
/** Travado, o mapa não captura o gesto: a página rola por cima dele. Em telas de toque já começa assim. */
const isLocked = ref(true);
const showGrid = ref(true);
const showAdminTools = ref(false);
const showOpLabels = ref(true);

const currentZoom = ref<number>(0);
const minZoom = ref<number>(0);
const maxZoom = ref<number>(100);

const updateZoomState = () => {
    if (!mapInstance.value) return;
    currentZoom.value = mapInstance.value.getZoom();
    minZoom.value = mapInstance.value.getMinZoom();
    maxZoom.value = mapInstance.value.getMaxZoom();
};

const isMaxZoom = computed(() => {
    if (!mapInstance.value) return false;
    return currentZoom.value >= maxZoom.value;
});

const isMinZoom = computed(() => {
    if (!mapInstance.value) return false;
    return currentZoom.value <= minZoom.value;
});
const isDrawMode = ref(false);
const areas = ref<IMapArea[]>([]);
const areaGuides = shallowRef<[number, number][][]>([]);
// camadas visuais (menu "Camadas do mapa"); no modo edição desenhos e nomes aparecem sempre
const showDrawings = ref(true);
const showLabels = ref(true);
const showMeasures = ref(false);
const showLayersMenu = ref(false);
const layersPopover = ref<InstanceType<typeof Popover> | null>(null);
const layerOptions = computed(() => [
    ...(isGlobal.value ? [] : [
        { id: 'layer_grid', label: 'Grade (A, B, C… × 1, 2, 3…)', model: showGrid },
        { id: 'layer_drawings', label: 'Desenhos das áreas', model: showDrawings },
        { id: 'layer_labels', label: 'Nomes das áreas', model: showLabels },
        { id: 'layer_measures', label: 'Metragem', model: showMeasures }
    ]),
    ...(isTransmitting.value ? [{ id: 'layer_operators', label: 'Nomes dos operadores', model: showOpLabels }] : [])
]);
const measuresGroup = L.layerGroup();
const areaLayer = shallowRef<L.LayerGroup | null>(null);

const isTransmitting = ref(false);
const isStartingLocation = ref(false);
const isSimulating = ref(false);
const isMedic = ref(false);
const isDead = ref(false);
const lastKnownPos = ref<{ lat: number; lng: number; heading: number }>({ lat: 0, lng: 0, heading: 0 });
let simulationInterval: ReturnType<typeof setInterval> | null = null;
let watchId: number | null = null;

const globalTileLayer = shallowRef<L.TileLayer | null>(null);
const tacticalOverlayLayer = shallowRef<L.ImageOverlay | null>(null);
const arenaBounds = shallowRef<L.LatLngBounds | null>(null);

const isGlobal = computed(() => settingsStore.showGlobalMap);
const isTogglingGlobal = ref(false);

const isBlueTeam = computed(() => settingsStore.blueTeam.includes(operator.value?.$id || ''));
const isYellowTeam = computed(() => settingsStore.yellowTeam.includes(operator.value?.$id || ''));
const isRanger = computed(() => settingsStore.rangers.includes(operator.value?.$id || ''));

const canSeeOperator = (targetOpId: string): boolean => {
    if (!targetOpId) return false;
    if (targetOpId === operator.value?.$id) return true;

    // Se estiver no Modo Mapa Global ou se a separação de equipes não estiver ativa/configurada
    if (!settingsStore.isTeamSeparationActive) {
        return true;
    }

    // Se o usuário logado for um Ranger (Fiscal do Jogo), ele vê todo mundo
    if (isRanger.value) return true;

    // Se o alvo for um Ranger e quem está visualizando não for Ranger, não enxerga o Ranger
    if (settingsStore.rangers.includes(targetOpId)) {
        return false;
    }

    if (isBlueTeam.value) {
        return settingsStore.blueTeam.includes(targetOpId);
    }
    if (isYellowTeam.value) {
        return settingsStore.yellowTeam.includes(targetOpId);
    }
    return !settingsStore.blueTeam.includes(targetOpId) && !settingsStore.yellowTeam.includes(targetOpId);
};

const getOperatorTeamClass = (targetOpId: string): string => {
    if (settingsStore.isTeamSeparationActive) {
        if (settingsStore.rangers.includes(targetOpId)) {
            return 'team-ranger';
        }
        if (settingsStore.blueTeam.includes(targetOpId)) {
            return 'team-blue';
        }
        if (settingsStore.yellowTeam.includes(targetOpId)) {
            return 'team-yellow';
        }
    }

    return 'team-default';
};

const MAX_DISPLAYED_MESSAGES = 150;

const applyMapMode = (isGlobalMode: boolean) => {
    const map = mapInstance.value;
    if (!map) return;

    if (isGlobalMode) {
        if (tacticalOverlayLayer.value && map.hasLayer(tacticalOverlayLayer.value)) {
            map.removeLayer(tacticalOverlayLayer.value);
        }
        if (gridLayerGroup.value && map.hasLayer(gridLayerGroup.value)) {
            map.removeLayer(gridLayerGroup.value);
        }
        if (polylinesLayerGroup.value && map.hasLayer(polylinesLayerGroup.value)) {
            map.removeLayer(polylinesLayerGroup.value);
        }

        if (globalTileLayer.value && !map.hasLayer(globalTileLayer.value)) {
            globalTileLayer.value.addTo(map);
        }

        map.setBearing(0);
        map.setMinZoom(14);
        map.setMaxZoom(19);

        if (lastKnownPos.value.lat && lastKnownPos.value.lng) {
            map.setView([lastKnownPos.value.lat, lastKnownPos.value.lng], 17, { animate: true });
        } else if (arenaBounds.value) {
            map.setView(arenaBounds.value.getCenter(), 16, { animate: true });
        }

        getCurrentUserLocation({
            enableHighAccuracy: true,
            maximumAge: 5000,
            timeout: 10000
        }).then((pos) => {
            const lat = Number(pos.lat.toFixed(6));
            const lng = Number(pos.lng.toFixed(6));
            lastKnownPos.value = { ...lastKnownPos.value, lat, lng };
            if (mapInstance.value && isGlobal.value) {
                mapInstance.value.setView([lat, lng], 17, { animate: true });
            }
        }).catch((err) => {
            console.warn('Não foi possível obter a localização GPS para o Modo Global:', err);
        });
    } else {
        if (globalTileLayer.value && map.hasLayer(globalTileLayer.value)) {
            map.removeLayer(globalTileLayer.value);
        }
        if (tacticalOverlayLayer.value && !map.hasLayer(tacticalOverlayLayer.value)) {
            tacticalOverlayLayer.value.addTo(map);
        }

        if (showGrid.value && gridLayerGroup.value && !map.hasLayer(gridLayerGroup.value)) {
            gridLayerGroup.value.addTo(map);
        }
        if (polylinesLayerGroup.value && !map.hasLayer(polylinesLayerGroup.value)) {
            polylinesLayerGroup.value.addTo(map);
        }

        map.setBearing(Math.abs(-128));
        if (arenaBounds.value) {
            const minZoomLevel = 19;
            const targetZoom = initialZoom.value || 20;
            map.setMinZoom(minZoomLevel);
            map.setMaxZoom(23);
            map.setView(arenaBounds.value.getCenter(), targetZoom, { animate: true });
        }
    }
    updateZoomState();
};

watch(() => settingsStore.showGlobalMap, (newVal) => {
    applyMapMode(newVal);
});

const toggleGlobalMap = async () => {
    if (isTogglingGlobal.value) return;
    isTogglingGlobal.value = true;
    try {
        const newStatus = !settingsStore.showGlobalMap;
        const docId = settingsStore.config?.$id;

        if (settingsStore.config) {
            settingsStore.config.global_map = newStatus;
        }

        applyMapMode(newStatus);

        await SettingsService.upsert(docId, {
            global_map: newStatus
        });

        await settingsStore.refresh();
    } catch (error) {
        console.error('Erro ao alternar o Modo Mapa Global:', error);
    } finally {
        isTogglingGlobal.value = false;
    }
};

const broadcastCurrentState = () => {
    if (!operator.value?.$id) return;

    const currentLat = lastKnownPos.value.lat;
    const currentLng = lastKnownPos.value.lng;
    const currentHeading = lastKnownPos.value.heading;

    updateOperatorMarker({
        $id: operator.value.$id,
        codename: operator.value.codename || 'Operador',
        avatar: operator.value.avatar,
        latitude: currentLat,
        longitude: currentLng,
        heading: currentHeading,
        is_online: isTransmitting.value || isSimulating.value,
        is_medic: isMedic.value,
        is_dead: isDead.value
    });

    TacticalPeerService.broadcastPosition({
        type: 'LOCATION_UPDATE',
        opId: operator.value.$id,
        codename: operator.value.codename || 'Operador',
        avatar: operator.value.avatar,
        latitude: currentLat,
        longitude: currentLng,
        heading: currentHeading,
        is_online: isTransmitting.value || isSimulating.value,
        is_medic: isMedic.value,
        is_dead: isDead.value
    });
};

const toggleMedicStatus = () => {
    const codename = operator.value?.codename || 'Operador';
    isMedic.value = !isMedic.value;
    if (isMedic.value && isDead.value) {
        isDead.value = false;
    }
    broadcastCurrentState();

    const msgText = isMedic.value
        ? `${codename} foi atingido e solicita médico.`
        : `${codename} foi curado e retornou ao combate.`;

    sendChatMessage(msgText, isMedic.value, true);
};

const toggleDeadStatus = () => {
    const codename = operator.value?.codename || 'Operador';
    isDead.value = !isDead.value;
    if (isDead.value && isMedic.value) {
        isMedic.value = false;
    }
    broadcastCurrentState();

    const msgText = isDead.value
        ? `${codename} foi eliminado (KIA).`
        : `${codename} fez respawn e retornou ao combate.`;

    sendChatMessage(msgText, isDead.value, true);
};

interface IChatMessage {
    id: string;
    opId: string;
    codename: string;
    avatar?: string;
    text: string;
    timestamp: number;
    isCallout?: boolean;
    isSelf?: boolean;
    severity?: string;
    isSystem?: boolean;
}

interface IPeerStatusInfo {
    codename: string;
    state: string;
}

const showChatDrawer = ref(false);
const chatMessages = ref<IChatMessage[]>([]);
const chatInputText = ref('');
const unreadChatCount = ref(0);
const chatContainerRef = ref<HTMLElement | null>(null);
const peerStatusMap = ref<Map<string, IPeerStatusInfo>>(new Map());

watch(showChatDrawer, (isOpen) => {
    if (isOpen) {
        document.body.style.overflow = 'hidden';
    } else {
        document.body.style.overflow = '';
    }
});

let heartbeatInterval: ReturnType<typeof setInterval> | null = null;
let meshInterval: ReturnType<typeof setInterval> | null = null;
let unsubscribeOnlineChanges: (() => void) | null = null;
let peerWatchdogInterval: ReturnType<typeof setInterval> | null = null;
let chatRetryInterval: ReturnType<typeof setInterval> | null = null;

const activePeerCount = computed(() => activeConnectionCount.value);

const totalConnectedOperators = computed(() => {
    return activePeerCount.value + 1;
});

const peerStatusList = computed(() => {
    return Array.from(peerStatusMap.value.entries())
        .map(([peerId, info]) => ({ peerId, ...info }))
        .sort((a, b) => a.codename.localeCompare(b.codename));
});

const isNetworkActive = computed(() => isTransmitting.value || isSimulating.value);

const quickCallouts: Array<{ label: string; text: string; desc: string; isCallout: boolean; severity?: string }> = [
    { label: 'QAP', text: '📻 QAP - Na escuta / Pronto para receber mensagens.', desc: 'Na escuta / Pronto para receber mensagens.', isCallout: false },
    { label: 'QRV', text: '⚡ QRV - À disposição / Pronto para cumprir a missão.', desc: 'À disposição / Pronto para cumprir a missão.', isCallout: false },
    { label: 'QSL', text: '👍 QSL - Entendido / Mensagem recebida e compreendida.', desc: 'Entendido / Mensagem recebida e compreendida.', isCallout: false },
    { label: 'QRA', text: '🪪 QRA - Solicitando codinome do operador.', desc: 'Solicitar codinome do operador.', isCallout: false },
    { label: 'QRX', text: '⏳ QRX - Aguarde um instante na linha / Aguarde instruções.', desc: 'Aguarde um instante na linha.', isCallout: false },
    { label: 'QTH', text: '📍 QTH - Solicitando localização atual no mapa / campo.', desc: 'Solicitar localização atual.', isCallout: false },
    { label: 'QTR', text: '🕒 QTR - Solicitando horário exato.', desc: 'Solicitar horário exato.', isCallout: false },
    { label: 'QSJ', text: '📦 QSJ - Munição / BBS / Recursos de jogo.', desc: 'Recursos / Munição / BBS.', isCallout: false },
    { label: 'TKS', text: '🤝 TKS - Obrigado! Câmbio e desligo.', desc: 'Obrigado / Thanks.', isCallout: false },
    { label: 'FOE', text: '🪖 FOE - Inimigo avistado no campo!', desc: 'Inimigo avistado no campo!', isCallout: true },
    { label: 'MED', text: '🩺 MED - Solicito atendimento médico / KI!', desc: 'Solicitar médico no local.', isCallout: true },
    { label: 'SUP', text: '🔥 SUP - Solicitando fogo de supressão / cobertura!', desc: 'Solicitar fogo de supressão.', isCallout: true },
    { label: 'ADV', text: '🏃 ADV - Avançando para o objetivo / base!', desc: 'Avançando para o objetivo.', isCallout: false },
    { label: 'DEF', text: '🛡️ DEF - Defendendo posição tática!', desc: 'Defendendo posição atual.', isCallout: false },
    { label: 'CLR', text: '🟢 CLR - Posição limpa / área segura!', desc: 'Área limpa e segura.', isCallout: false },
    { label: 'REG', text: '🔄 REG - Regressando / Retornando para a base!', desc: 'Regressando para a base.', isCallout: false }
];

const formatTime = (ts: number) => {
    return dayjs(ts).format('HH:mm');
};

const connectToAllPeers = async () => {
    if (!isNetworkActive.value) return;

    try {
        const ops = await OperatorService.listOnline();
        ops.forEach((op) => {
            if (op.$id !== operator.value?.$id && canSeeOperator(op.$id)) {
                TacticalPeerService.connectToPeer(op.$id, op.codename);
            }
        });
    } catch (err) {
        console.warn('Erro ao conectar à malha P2P da equipe:', err);
    }
};

const toggleChatDrawer = () => {
    showChatDrawer.value = !showChatDrawer.value;
    if (showChatDrawer.value) {
        unreadChatCount.value = 0;
        connectToAllPeers();
        scrollToBottom();
    }
};

const scrollToBottom = () => {
    requestAnimationFrame(() => {
        if (chatContainerRef.value) {
            chatContainerRef.value.scrollTop = chatContainerRef.value.scrollHeight;
        }
    });
};

const vibrateForChatMessage = (
    msg: IPeerChatPayload,
) => {
    if (
        typeof navigator === 'undefined' ||
        !('vibrate' in navigator)
    ) {
        return;
    }

    if (msg.isCallout) {
        // Padrão de vibração tático forte e prolongado (Alerta de Combate)
        // 300ms vibra | 100ms pausa | 300ms vibra | 100ms pausa | 500ms vibra forte
        navigator.vibrate([300, 100, 300, 100, 500]);
        return;
    }

    navigator.vibrate(150);
};

const receiveChatMessage = (
    msg: IPeerChatPayload,
) => {
    if (msg.opId && !canSeeOperator(msg.opId)) {
        return;
    }

    if (
        chatMessages.value.some(
            (message) => message.id === msg.id,
        )
    ) {
        return;
    }

    chatMessages.value.push({
        ...msg,
        isSystem: !!msg.isSystem,
    });

    // Cap: remove mensagens mais antigas do topo pra manter o DOM leve
    if (chatMessages.value.length > MAX_DISPLAYED_MESSAGES) {
        chatMessages.value.splice(
            0,
            chatMessages.value.length - MAX_DISPLAYED_MESSAGES,
        );
    }

    vibrateForChatMessage(msg);

    if (!showChatDrawer.value) {
        unreadChatCount.value++;
    }

    scrollToBottom();
};

const handlePeerDisconnected = (peerId: string, codename: string) => {
    const opId = peerId.replace('airsoft-op-', '');
    updateOperatorMarker({ $id: opId, is_online: false });

    peerStatusMap.value.set(peerId, { codename, state: 'disconnected' });
    peerStatusMap.value = new Map(peerStatusMap.value);

    chatMessages.value.push({
        id: `sys-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        opId: 'system',
        codename: 'Sistema',
        text: `${codename} se desconectou da rede.`,
        timestamp: Date.now(),
        isSystem: true
    });

    if (chatMessages.value.length > MAX_DISPLAYED_MESSAGES) {
        chatMessages.value.splice(0, chatMessages.value.length - MAX_DISPLAYED_MESSAGES);
    }

    if (!showChatDrawer.value) {
        unreadChatCount.value++;
    } else {
        scrollToBottom();
    }
};

const handlePeerReconnected = (
    peerId: string,
    codename: string,
) => {
    console.info(
        `[Tactical] ${codename} (${peerId}) reconectou à rede.`,
    );

    peerStatusMap.value.set(peerId, { codename, state: 'connected' });
    peerStatusMap.value = new Map(peerStatusMap.value);

    chatMessages.value.push({
        id: `sys-${Date.now()}-${Math.random()
            .toString(36)
            .substring(2, 9)}`,
        opId: 'system',
        codename: 'Sistema',
        text: `${codename} reconectou à rede.`,
        timestamp: Date.now(),
        isSystem: true,
    });

    if (chatMessages.value.length > MAX_DISPLAYED_MESSAGES) {
        chatMessages.value.splice(0, chatMessages.value.length - MAX_DISPLAYED_MESSAGES);
    }

    if (!showChatDrawer.value) {
        unreadChatCount.value++;
    } else {
        scrollToBottom();
    }
};

// SUBSTITUIR handlePeerStatus inteiro
const handlePeerStatus = (
    peerId: string,
    codename: string,
    state: string,
) => {
    peerStatusMap.value.set(peerId, { codename, state });
    // Força reatividade do Map
    peerStatusMap.value = new Map(peerStatusMap.value);

    if (state === 'unstable') {
        console.warn(`[Tactical] ${codename} está com conexão instável.`);
    }

    if (state === 'reconnecting') {
        console.warn(`[Tactical] Reconectando com ${codename}...`);
    }
};

const sendChatMessage = (textToSend?: string, isCallout = false, isSystem = false) => {
    const text = (textToSend || chatInputText.value).trim();
    if (!text || !operator.value?.$id) return;

    connectToAllPeers();

    const newMsg: IChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        opId: operator.value.$id,
        codename: operator.value.codename || 'Operador',
        avatar: operator.value.avatar,
        text: text,
        timestamp: Date.now(),
        isCallout: isCallout,
        isSelf: true,
        isSystem
    };

    chatMessages.value.push(newMsg);

    if (chatMessages.value.length > MAX_DISPLAYED_MESSAGES) {
        chatMessages.value.splice(
            0,
            chatMessages.value.length - MAX_DISPLAYED_MESSAGES,
        );
    }

    TacticalPeerService.sendChatMessage({
        id: newMsg.id,
        opId: newMsg.opId,
        codename: newMsg.codename,
        avatar: newMsg.avatar,
        text: newMsg.text,
        timestamp: newMsg.timestamp,
        isCallout,
        isSystem
    });

    if (!textToSend) {
        chatInputText.value = '';
    }

    scrollToBottom();
};

const updateOperatorMarker = (op: Partial<IOperator> & { $id: string; is_medic?: boolean; is_dead?: boolean }) => {
    if (!operatorsLayerGroup.value) return;

    const opId = op.$id;
    const isCurrentOp = opId === operator.value?.$id;
    const isOnline = op.is_online;
    const lat = op.latitude !== undefined && op.latitude !== null ? Number(op.latitude) : NaN;
    const lng = op.longitude !== undefined && op.longitude !== null ? Number(op.longitude) : NaN;
    const codename = op.codename || 'Operador';
    const avatarUrl = op.avatar || '/images/default-avatar.png';
    const isMedicOp = !!op.is_medic;
    const isDeadOp = !!op.is_dead;

    // Só exibe qualquer operador se a transmissão de localização ou simulação estiver ativa
    if (isCurrentOp && !isTransmitting.value && !isSimulating.value) {
        const existingMarker = operatorMarkers.get(opId);
        if (existingMarker) {
            operatorsLayerGroup.value.removeLayer(existingMarker);
            operatorMarkers.delete(opId);
        }
        return;
    }

    if (!canSeeOperator(opId) || !isOnline || isNaN(lat) || isNaN(lng)) {
        const existingMarker = operatorMarkers.get(opId);
        if (existingMarker) {
            operatorsLayerGroup.value.removeLayer(existingMarker);
            operatorMarkers.delete(opId);
        }
        return;
    }

    let classBadge = '';

    if (isMedicOp || isDeadOp) {
        if (isMedicOp) {
            classBadge = "medic"
        }
        if (isDeadOp) {
            classBadge = "dead"
        }
    }

    const teamClass = getOperatorTeamClass(opId);

    const iconHtml = `
        <div class="tactical-op-marker ${teamClass}">
        <div class="op-pulse ${classBadge} ${teamClass}"></div>
        <div class="op-avatar-circle ${classBadge} ${teamClass}"> 
            <img src="${avatarUrl}" alt="${codename}" class="op-avatar-img" onerror="this.src='/favicon.ico'" />
        </div>
            <div class="op-label ${teamClass}">${codename}</div>
        </div>
    `;

    const customIcon = L.divIcon({
        html: iconHtml,
        className: 'tactical-op-container',
        iconSize: [40, 52],
        iconAnchor: [20, 16]
    });

    const existingMarker = operatorMarkers.get(opId);
    const isDraggable = isCurrentOp;

    if (existingMarker) {
        existingMarker.setLatLng([lat, lng]);
        existingMarker.setIcon(customIcon);
        existingMarker.setZIndexOffset(2000);
        if (isCurrentOp && existingMarker.dragging) {
            existingMarker.dragging.enable();
        }
    } else {
        const newMarker = L.marker([lat, lng], {
            icon: customIcon,
            zIndexOffset: 2000,
            draggable: isDraggable
        });

        if (isCurrentOp) {
            newMarker.on('dragend', () => {
                const pos = newMarker.getLatLng();
                const draggedLat = Number(pos.lat.toFixed(6));
                const draggedLng = Number(pos.lng.toFixed(6));
                lastKnownPos.value = { ...lastKnownPos.value, lat: draggedLat, lng: draggedLng };
                broadcastCurrentState();
            });
        }

        newMarker.bindPopup(`<b>${codename}</b><br>Lat: ${lat}<br>Lng: ${lng}`);
        newMarker.addTo(operatorsLayerGroup.value);
        operatorMarkers.set(opId, newMarker);
    }
};

const isRefreshingLocation = ref(false);

const refreshLocation = async () => {
    if (!gps.isSupported.value) {
        notify('Geolocalização não é suportada neste navegador.');
        return;
    }

    // Feedback visual instantâneo se já tivermos uma posição recente
    if (mapInstance.value && lastKnownPos.value.lat && lastKnownPos.value.lng) {
        mapInstance.value.setView([lastKnownPos.value.lat, lastKnownPos.value.lng], 17, { animate: true });
    }

    isRefreshingLocation.value = true;
    try {
        const pos = await getCurrentUserLocation({
            enableHighAccuracy: true,
            maximumAge: 5000, // Aceita leituras dos últimos 5s em vez de forçar busca fria do zero (maximumAge: 0)
            timeout: 5000     // Reduz o tempo limite de espera de 15s para 5s
        });

        const lat = Number(pos.lat.toFixed(6));
        const lng = Number(pos.lng.toFixed(6));
        const heading = 0;

        lastKnownPos.value = { lat, lng, heading };

        if (mapInstance.value) {
            mapInstance.value.setView([lat, lng], 17, { animate: true });
        }

        if (isTransmitting.value || isSimulating.value) {
            broadcastCurrentState();
        }
    } catch (err) {
        const error = err as Error;
        console.error('Erro ao atualizar posição GPS:', error);
        notify(error.message || 'Não foi possível atualizar o sinal GPS.');
    } finally {
        isRefreshingLocation.value = false;
    }
};

const startLocationTransmission = () => {
    if (!gps.isSupported.value) {
        notify('Geolocalização não é suportada neste navegador.');
        return;
    }

    if (isTransmitting.value) return;

    isStartingLocation.value = true;

    if (operator.value?.$id) {
        OperatorService.setOnlineStatus(operator.value.$id, true);
    }

    connectToAllPeers();

    const id = gps.startWatching(
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 3000 },
        (pos) => {
            isStartingLocation.value = false;
            isTransmitting.value = true;

            const lat = Number(pos.lat.toFixed(6));
            const lng = Number(pos.lng.toFixed(6));
            const heading = 0;

            lastKnownPos.value = { lat, lng, heading };
            broadcastCurrentState();
        }
    );
    watchId = id;
};

const stopLocationTransmission = async () => {
    gps.stopWatching();
    watchId = null;
    isTransmitting.value = false; // já estava aqui, ok

    if (operator.value?.$id) {
        // Desconecta a malha ANTES de qualquer chamada de rede assíncrona,
        // pra garantir que nenhum novo connectToPeer aconteça durante o await abaixo
        if (!isSimulating.value) {
            TacticalPeerService.disconnectAllConnections();
        }

        await OperatorService.setOnlineStatus(operator.value.$id, false);

        TacticalPeerService.broadcastPosition({
            type: 'LOCATION_UPDATE',
            opId: operator.value.$id,
            latitude: 0,
            longitude: 0,
            is_online: false,
            is_medic: false,
            is_dead: false
        });
        updateOperatorMarker({ $id: operator.value.$id, is_online: false });

        operatorMarkers.forEach((marker, opId) => {
            if (opId !== operator.value?.$id) {
                operatorsLayerGroup.value?.removeLayer(marker);
                operatorMarkers.delete(opId);
            }
        });
    }
};

const toggleLocationTransmission = async () => {
    if (!operator.value?.$id) {
        notify('É necessário estar logado como operador para transmitir localização.');
        return;
    }

    if (isTransmitting.value) {
        await stopLocationTransmission();
    } else {
        startLocationTransmission();
    }
};

const toggleSimulation = () => {
    if (isSimulating.value) {
        if (simulationInterval) {
            clearInterval(simulationInterval);
            simulationInterval = null;
        }
        isSimulating.value = false;
        if (operator.value?.$id) {
            if (!isTransmitting.value) {
                OperatorService.setOnlineStatus(operator.value.$id, false);
            }
            updateOperatorMarker({
                $id: operator.value.$id,
                is_online: false
            });
        }
        return;
    }

    if (!operator.value?.$id) {
        notify('É necessário estar logado como operador para simular.');
        return;
    }

    if (isTransmitting.value && watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
        isTransmitting.value = false;
    }

    OperatorService.setOnlineStatus(operator.value.$id, true);
    connectToAllPeers();

    isSimulating.value = true;
    let angle = 0;
    const baseLat = -12.890538;
    const baseLng = -38.319240;
    const radiusLat = 0.00018;
    const radiusLng = 0.00022;

    const sendFakePos = () => {
        angle += 0.4;
        const fakeLat = Number((baseLat + Math.sin(angle) * radiusLat).toFixed(6));
        const fakeLng = Number((baseLng + Math.cos(angle) * radiusLng).toFixed(6));
        const fakeHeading = Math.round((((angle * 180 / Math.PI) % 360) + 360) % 360);

        lastKnownPos.value = { lat: fakeLat, lng: fakeLng, heading: fakeHeading };
        broadcastCurrentState();
    };

    sendFakePos();
    simulationInterval = setInterval(sendFakePos, 3000);
};

watch(showGrid, (visible) => {
    const map = mapInstance.value;
    const grid = gridLayerGroup.value;
    if (!map || !grid || isGlobal.value) return;
    if (visible) grid.addTo(map);
    else map.removeLayer(grid);
});

const zoomIn = () => {
    if (mapInstance.value && !isMaxZoom.value) {
        mapInstance.value.zoomIn();
    }
};

const zoomOut = () => {
    if (mapInstance.value && !isMinZoom.value) {
        mapInstance.value.zoomOut();
    }
};

const recenterMap = () => {
    if (!mapInstance.value) return;
    mapInstance.value.invalidateSize();

    if (settingsStore.showGlobalMap && lastKnownPos.value.lat && lastKnownPos.value.lng) {
        mapInstance.value.setView([lastKnownPos.value.lat, lastKnownPos.value.lng], 17, { animate: true });
    } else if (initialBounds.value) {
        if (initialZoom.value) {
            mapInstance.value.setView(initialBounds.value.getCenter(), initialZoom.value, { animate: true });
        } else {
            mapInstance.value.fitBounds(initialBounds.value, { animate: true });
        }
    }
    updateZoomState();
};

const toggleFullscreen = () => {
    if (!mapWrapperRef.value) return;
    if (!document.fullscreenElement) {
        if (mapWrapperRef.value.requestFullscreen) {
            mapWrapperRef.value.requestFullscreen();
        }
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        }
    }
};

// o cadeado vale também em tela cheia; só a edição precisa do mapa solto
const isFrozen = computed(() => isLocked.value && !isDrawMode.value);
let frozen: L.Handler[] = [];
watch([mapInstance, isFrozen], () => {
    const map = mapInstance.value as (L.Map & { touchGestures?: L.Handler; touchRotate?: L.Handler; shiftKeyRotate?: L.Handler }) | null;
    if (!map) return;
    frozen.forEach((handler) => handler.enable());
    // guarda o que estava ligado: destravar não pode ligar o que o mapa não usava
    frozen = isFrozen.value
        // shiftKeyRotate religa o zoom a cada giro da roda; vem antes para o religamento manter a ordem do plugin
        ? [map.shiftKeyRotate, map.dragging, map.touchZoom, map.scrollWheelZoom, map.doubleClickZoom, map.boxZoom, map.keyboard, map.touchGestures, map.touchRotate].filter((handler): handler is L.Handler => !!handler?.enabled())
        : [];
    frozen.forEach((handler) => handler.disable());
});

const handleFullscreenChange = () => {
    isFullscreen.value = !!document.fullscreenElement;
    setTimeout(() => {
        if (mapInstance.value) {
            mapInstance.value.invalidateSize();
        }
    }, 100);
};

// posição e rotação da arena
const ANGLE_DEGREES = -128;
const centerLat = -12.8905382;
const centerLng = -38.3192403;
const metersPerLat = 111320;
const metersPerLng = 111320 * Math.cos((centerLat * Math.PI) / 180);
let rotatedMapUrl = '';

/** Linha de alerta (fita zebrada): limite da arena. Sempre visível, assim como "ZONA PROIBIDA". */
const ALERT_LINE: [number, number][] = [[-12.890645, -38.318709], [-12.890985, -38.319142], [-12.890927, -38.319214], [-12.890547, -38.319647], [-12.890362, -38.319479], [-12.89028, -38.31941], [-12.890042, -38.3192], [-12.890645, -38.318709]];

/**
 * Eixos da tela no mapa tático, em metros (leste, norte): a imagem foi girada ANGLE_DEGREES e o mapa a desvira pelo `bearing`,
 * então direita/baixo da imagem são direita/baixo da tela.
 */
const SCREEN_ANGLE = (-ANGLE_DEGREES * Math.PI) / 180;
const SCREEN_RIGHT: [number, number] = [Math.cos(SCREEN_ANGLE), Math.sin(SCREEN_ANGLE)];
const SCREEN_DOWN: [number, number] = [Math.sin(SCREEN_ANGLE), -Math.cos(SCREEN_ANGLE)];
const toScreenMeters = ([lat, lng]: [number, number]): [number, number] => {
    const east = (lng - centerLng) * metersPerLng;
    const north = (lat - centerLat) * metersPerLat;
    return [east * SCREEN_RIGHT[0] + north * SCREEN_RIGHT[1], east * SCREEN_DOWN[0] + north * SCREEN_DOWN[1]];
};
const fromScreenMeters = (x: number, y: number): [number, number] => [
    centerLat + (x * SCREEN_RIGHT[1] + y * SCREEN_DOWN[1]) / metersPerLat,
    centerLng + (x * SCREEN_RIGHT[0] + y * SCREEN_DOWN[0]) / metersPerLng
];

/** Grade e zonas da arena. Uma camada do Leaflet só vive em um mapa: a tela e a imagem baixada criam as suas. */
const createTacticalLayers = () => {
    // Grade tática alinhada à tela, cobrindo a arena: células de 10 m, colunas A, B, C… e linhas 1, 2, 3…
    const STEP_METERS = 10;
    const projected = ALERT_LINE.map(toScreenMeters);
    // menor número de células inteiras que cobre a arena, centrado nela (sem coluna/linha sobrando de um lado só)
    const cover = (values: number[]) => {
        const [min, max] = [Math.min(...values), Math.max(...values)];
        const count = Math.ceil((max - min) / STEP_METERS);
        return { start: (min + max) / 2 - (count * STEP_METERS) / 2, count };
    };
    const columns = cover(projected.map(([x]) => x));
    const rows = cover(projected.map(([, y]) => y));
    const [x0, y0] = [columns.start, rows.start];
    const [x1, y1] = [x0 + columns.count * STEP_METERS, y0 + rows.count * STEP_METERS];
    const gridCorners = [fromScreenMeters(x0, y0), fromScreenMeters(x1, y0), fromScreenMeters(x1, y1), fromScreenMeters(x0, y1)];

    const gridGroup = L.layerGroup();
    const gridLine = (from: [number, number], to: [number, number]) =>
        // 1px: com 0,1px a linha some sobre a foto (o navegador quase não pinta), mesmo estando por cima dela
        L.polyline([from, to], { pane: 'gridPane', color: '#ffffff', weight: 1, opacity: 0.32, interactive: false }).addTo(gridGroup);
    const gridLabel = (text: string, at: [number, number], offset: [number, number]) =>
        L.tooltip({ pane: 'gridLabelPane', permanent: true, direction: 'center', className: 'tactical-zone-tooltip-bare', offset })
            .setContent(`<div class="grid-label">${text}</div>`).setLatLng(at).addTo(gridGroup);
    // letra acima da coluna, número à esquerda da linha (12px da grade, para a fonte de 10px)
    for (let column = 0; column <= columns.count; column++) {
        const x = x0 + column * STEP_METERS;
        gridLine(fromScreenMeters(x, y0), fromScreenMeters(x, y1));
        if (column < columns.count) gridLabel(String.fromCharCode(65 + column), fromScreenMeters(x + STEP_METERS / 2, y0), [0, -12]);
    }
    for (let row = 0; row <= rows.count; row++) {
        const y = y0 + row * STEP_METERS;
        gridLine(fromScreenMeters(x0, y), fromScreenMeters(x1, y));
        if (row < rows.count) gridLabel(String(row + 1), fromScreenMeters(x0, y + STEP_METERS / 2), [-12, 0]);
    }

    const shapesGroup = L.layerGroup();

    const areasGroup = L.layerGroup().addTo(shapesGroup);

    // 🚩 BASE A & BASE B (Coordenadas dinâmicas do SettingsStore); somem com "Nomes das áreas"
    L.tooltip({
        permanent: true,
        direction: 'center',
        className: 'tactical-zone-tooltip-bare map-area-label'
    })
        .setContent('<div class="tactical-rotated-box base base-a">A</div>')
        .setLatLng(settingsStore.blueBaseCoords)
        .addTo(shapesGroup);

    L.tooltip({
        permanent: true,
        direction: 'center',
        className: 'tactical-zone-tooltip-bare map-area-label'
    })
        .setContent('<div class="tactical-rotated-box base base-b">B</div>')
        .setLatLng(settingsStore.yellowBaseCoords)
        .addTo(shapesGroup);

    // ⚠️ LINHA BIFÁSICA DE ALERTA (DUAS CORES: PRETO E AMARELO - TIPO FITA ZEBRADA DE SEGURANÇA)
    const alertLineCoords = ALERT_LINE;

    // 🛑 ZONA PROIBIDA (MÁSCARA E RÓTULOS NA ÁREA EXTERNA ÀS LINHAS DE ALERTA)
    const outerRing: [number, number][] = [
        [centerLat - 0.1, centerLng - 0.1],
        [centerLat - 0.1, centerLng + 0.1],
        [centerLat + 0.1, centerLng + 0.1],
        [centerLat + 0.1, centerLng - 0.1]
    ];

    L.polygon([outerRing, alertLineCoords], {
        fillOpacity: 0,
        interactive: false
    }).addTo(shapesGroup);

    // Rótulos "ZONA PROIBIDA" centralizados nos 4 lados da tela (Topo, Baixo, Esquerda, Direita)
    const forbiddenLabelsCoords: [number, number][] = [
        [-12.890876, -38.31954],
        [-12.890247, -38.318803],
        [-12.890965, -38.318802],
        [-12.890158, -38.31954]
    ];

    const forbiddenLabels = forbiddenLabelsCoords.map((coord) =>
        L.tooltip({
            permanent: true,
            direction: 'center',
            className: 'tactical-zone-tooltip-bare'
        })
            .setContent('<div class="zone-forbidden">ZONA PROIBIDA</div>')
            .setLatLng(coord)
            .addTo(shapesGroup)
    );

    // 1. Linha de fundo contínua (Cor de fundo: Surface 950)
    L.polyline(alertLineCoords, {
        pane: 'safetyLinePane',
        color: 'var(--p-surface-950)',
        weight: 6,
        opacity: 1,
        lineCap: 'butt',
        lineJoin: 'miter',
        interactive: false
    }).addTo(shapesGroup);

    // 2. Linha superior tracejada (Cor de topo: Yellow 500)
    L.polyline(alertLineCoords, {
        pane: 'safetyLinePane',
        color: 'var(--p-yellow-500)',
        weight: 6,
        dashArray: '15, 15',
        opacity: 1,
        lineCap: 'butt',
        lineJoin: 'miter',
        interactive: false
    }).addTo(shapesGroup);

    return { gridGroup, gridCorners, shapesGroup, areasGroup, alertLineCoords, forbiddenLabels };
};

/** Rótulo de metragem e onde ele pode ir se cobrir outro: deslocamentos de tela (`offsets`) ou ao longo de um lado (`along`). */
type MeasureTag = { tooltip: L.Tooltip; offsets?: [number, number][]; along?: [[number, number], [number, number]] };

/**
 * Metragem: área em m² das áreas desenhadas e, em destaque, da arena (linha de alerta), mais o comprimento de cada lado da arena.
 * Medidas geodésicas pelas coordenadas reais; o texto é só número formatado.
 * Devolve os rótulos em ordem de importância (o destaque da arena primeiro, os lados por último).
 */
const drawMeasures = (group: L.LayerGroup, arena: [number, number][]): MeasureTag[] => {
    const tag = (html: string, at: L.LatLngExpression, offset: [number, number] = [0, 0]) =>
        L.tooltip({ permanent: true, direction: 'center', className: 'tactical-zone-tooltip-bare', offset })
            .setContent(html).setLatLng(at).addTo(group);
    const tags: MeasureTag[] = [{
        tooltip: tag(`<div class="measure-label main">Arena: ${formatArea(polygonArea(arena))}</div>`, L.latLngBounds(arena).getCenter()),
        offsets: [[0, 0], [0, 24], [0, -24], [0, 48], [0, -48]]
    }];
    for (const area of areas.value) {
        if (area.points.length < 3) continue;
        const label = area.labels[0];
        // com rótulo: logo abaixo dele na tela (meia caixa do rótulo 9px + 3px de folga + meia caixa da medida 5px; o rectsOverlap
        // exige mais de 2px), descendo mais se cobrir algo; sem rótulo: no centro, como antes
        const first: [number, number] = label ? [0, 17] : [0, 14];
        tags.push({
            tooltip: tag(`<div class="measure-label">${formatArea(polygonArea(area.points))}</div>`,
                label ? labelPosition(area, label) : L.latLngBounds(area.points).getCenter(), first),
            offsets: [0, 12, 24, 36].map((extra) => [0, first[1] + extra])
        });
    }
    // lados da arena (sem rótulo): o comprimento fica em cima da linha, no meio do lado; se cobrir algo, desliza pela linha
    arena.forEach((point, i) => {
        const next = arena[(i + 1) % arena.length]!;
        const length = L.latLng(point).distanceTo(next);
        if (length >= 0.5) tags.push({ tooltip: tag(`<div class="measure-label">${formatLength(length)}</div>`, L.latLngBounds([point, next]).getCenter()), along: [point, next] });
    });
    return tags;
};

/**
 * Tira a metragem de cima dos rótulos (nomes, bases, "ZONA PROIBIDA") e de outras medidas: testa as posições permitidas
 * de cada uma, na ordem de importância, e esconde a que não couber em lugar nenhum. Mede na tela (depende do zoom).
 */
const placeMeasures = (map: L.Map, tags: MeasureTag[]) => {
    const taken = [...map.getContainer().querySelectorAll('.tactical-rotated-box, .zone-forbidden, .grid-label')]
        .map((element) => element.getBoundingClientRect())
        .filter((box) => box.width); // rótulo oculto não ocupa lugar
    for (const { tooltip, offsets, along } of tags) {
        const element = tooltip.getElement();
        if (!element || !map.hasLayer(tooltip)) continue;
        const candidates = along
            ? slideOffsets(map.latLngToContainerPoint(along[0]), map.latLngToContainerPoint(along[1]))
            : offsets ?? [[0, 0]];
        const fits = candidates.find((offset) => {
            tooltip.options.offset = offset;
            tooltip.update();
            const box = element.getBoundingClientRect();
            return !taken.some((other) => rectsOverlap(box, other));
        });
        element.style.visibility = fits ? '' : 'hidden';
        if (fits) taken.push(element.getBoundingClientRect());
    }
};

let measureTags: MeasureTag[] = [];
// depois do quadro, para os nomes das áreas (redesenhados pelo editor) já estarem na tela
const placeScreenMeasures = () => requestAnimationFrame(() => {
    if (mapInstance.value) placeMeasures(mapInstance.value, measureTags);
});

// refaz os rótulos quando liga/desliga ou quando uma área é salva
watch([showMeasures, areas, areaGuides], () => {
    measuresGroup.clearLayers();
    const arena = areaGuides.value[0];
    measureTags = showMeasures.value && arena ? drawMeasures(measuresGroup, arena) : [];
    placeScreenMeasures();
}, { deep: true });
// nomes e grade ocupam ou liberam espaço
watch([showLabels, showGrid, isDrawMode], placeScreenMeasures);

/** O mapa precisa deste painel antes de receber as zonas. */
const createSafetyPane = (map: L.Map) => {
    map.createPane('safetyLinePane', map.getPane('overlayPane'));
    // grade acima de tudo (desenhos, nomes, metragem, linha de alerta e marcadores) e sem receber cliques:
    // as linhas ficam num painel irmão dos dois do leaflet-rotate, girando junto com o rotatePane (copia o transform dele);
    // as letras/números ficam no topo do painel que não gira, onde estão os marcadores e os rótulos
    const rotatePane = map.getPane('rotatePane');
    const lines = map.createPane('gridPane', rotatePane?.parentElement ?? undefined);
    const labels = map.createPane('gridLabelPane', map.getPane('norotatePane'));
    lines.style.zIndex = rotatePane ? '500' : '690'; // girando: acima do rotatePane e do norotatePane (400); sem girar: logo abaixo dos rótulos da grade
    labels.style.zIndex = '700'; // acima dos marcadores (600) e dos rótulos (650)
    lines.style.pointerEvents = labels.style.pointerEvents = 'none';
    if (!rotatePane) return;
    const follow = () => {
        lines.style.transform = rotatePane.style.transform;
        lines.style.transformOrigin = rotatePane.style.transformOrigin;
    };
    follow();
    new MutationObserver(follow).observe(rotatePane, { attributes: true, attributeFilter: ['style'] });
};

const isDownloading = ref(false);

/**
 * Baixa o mapa tático (sem os operadores) em PNG de alta resolução (independente da tela), com a arena ocupando o máximo possível.
 * A imagem sai de um segundo mapa fora da tela: o mapa visível não é tocado (não pisca).
 */
const downloadMap = async () => {
    const bounds = arenaBounds.value;
    if (!bounds || !mapWrapperRef.value) return;
    isDownloading.value = true;

    // dentro do componente para herdar os estilos dos rótulos; o contêiner de fora é que fica longe da tela
    const holder = document.createElement('div');
    Object.assign(holder.style, { position: 'absolute', top: '0', left: '-100000px' });
    const element = document.createElement('div');
    const resize = (width: number, height: number) => Object.assign(element.style, { width: `${width}px`, height: `${height}px`, background: 'var(--p-surface-950)' });
    resize(window.screen.width, window.screen.height);
    holder.append(element);
    mapWrapperRef.value.append(holder);
    let map: L.Map | null = null;

    try {
        // mede no zoom padrão, para linhas e rótulos saírem na mesma proporção da tela
        const zoom = 20;
        map = L.map(element, {
            center: bounds.getCenter(), zoom, rotate: true, rotateControl: false, bearing: Math.abs(ANGLE_DEGREES),
            zoomControl: false, attributionControl: false, fadeAnimation: false, zoomAnimation: false
        });
        createSafetyPane(map);
        const overlay = L.imageOverlay(rotatedMapUrl, bounds).addTo(map);
        const { gridGroup, gridCorners, shapesGroup, areasGroup, alertLineCoords, forbiddenLabels } = createTacticalLayers();
        areas.value.forEach((area) => drawArea(areasGroup, area));
        const downloadMeasures = showMeasures.value ? drawMeasures(shapesGroup, alertLineCoords) : [];

        // com a grade ligada, o enquadramento cobre também a grade (que passa um pouco da arena) e suas letras/números
        const framed = showGrid.value ? [...alertLineCoords, ...gridCorners] : alertLineCoords;
        const frame = L.bounds(framed.map((coords) => map!.latLngToContainerPoint(coords)));
        // com a grade, o "ZONA PROIBIDA" de cima sobe acima das letras das colunas (senão cobre as do meio)
        // e os dos lados se afastam dos números das linhas; acompanha o tamanho do .grid-label (10px, a 12px da grade)
        const gridPad = showGrid.value ? 26 : 0;
        const margin = L.point(80 + gridPad, 24 + gridPad); // espaço em px para os rótulos "ZONA PROIBIDA" colados na linha
        const needed = frame.getSize().add(margin.multiplyBy(2));
        // imagem na proporção da arena (não da tela), sem esticar
        const width = Math.ceil(needed.x);
        const height = Math.ceil(needed.y);
        // densidade fixa: lado maior com ~3840 px, limitado a 16 MP para caber no canvas dos celulares
        const pixelRatio = Math.min(3840 / Math.max(width, height), Math.sqrt(16_000_000 / (width * height)));
        const middle = frame.getCenter();
        const around: [number, number][] = [
            [middle.x, frame.min!.y - 12 - gridPad], [middle.x, frame.max!.y + 12],
            [frame.min!.x - 40 - gridPad, middle.y], [frame.max!.x + 40 + gridPad, middle.y]
        ];
        forbiddenLabels.forEach((label, index) => label.setLatLng(map!.containerPointToLatLng(around[index]!)));
        const frameCenter = map.containerPointToLatLng(middle);

        resize(width, height);
        map.invalidateSize({ animate: false });
        map.setView(frameCenter, zoom, { animate: false });
        // respeita o que está ligado na tela
        if (showGrid.value) gridGroup.addTo(map);
        shapesGroup.addTo(map);
        await overlay.getElement()!.decode();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        // a imagem segue o menu "Camadas do mapa" à risca (mesmo no modo edição, em que a tela mostra tudo); bases A/B vão com os nomes
        const hide = (selector: string) => element.querySelectorAll<HTMLElement | SVGElement>(selector).forEach((item) => { item.style.display = 'none'; });
        if (!showDrawings.value) hide('.map-area-shape');
        if (!showLabels.value) hide('.map-area-label');
        placeMeasures(map, downloadMeasures);

        const link = document.createElement('a');
        link.download = `${Date.now()}-mapa-tatico.png`;
        link.href = await toPng(element, {
            width,
            height,
            pixelRatio,
        });
        link.click();
    } catch (error) {
        console.error('Erro ao baixar o mapa:', error);
        notify('Não foi possível gerar a imagem do mapa.');
    } finally {
        map?.remove();
        holder.remove();
        isDownloading.value = false;
    }
};

function rotateImage(src: string, degrees: number): Promise<{ url: string; width: number; height: number; origWidth: number; origHeight: number }> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.src = src;
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                reject(new Error('Contexto 2D do Canvas indisponível'));
                return;
            }

            const rad = (degrees * Math.PI) / 180;
            const sin = Math.abs(Math.sin(rad));
            const cos = Math.abs(Math.cos(rad));

            const newWidth = Math.round(img.width * cos + img.height * sin);
            const newHeight = Math.round(img.width * sin + img.height * cos);

            canvas.width = newWidth;
            canvas.height = newHeight;

            ctx.translate(newWidth / 2, newHeight / 2);
            ctx.rotate(rad);
            ctx.drawImage(img, -img.width / 2, -img.height / 2);

            resolve({
                url: canvas.toDataURL('image/png'),
                width: newWidth,
                height: newHeight,
                origWidth: img.width,
                origHeight: img.height
            });
        };
        img.onerror = (err) => reject(err);
    });
}

onMounted(async () => {
    const imageUrl = '/images/map.webp';

    const rotatedImage = await rotateImage(imageUrl, ANGLE_DEGREES);

    const altitude = 94.5;

    const rad = (ANGLE_DEGREES * Math.PI) / 180;
    const sin = Math.abs(Math.sin(rad));
    const cos = Math.abs(Math.cos(rad));

    const ORIGINAL_WIDTH_METERS = altitude > 0 ? altitude * 1.45 : 130;
    const ORIGINAL_HEIGHT_METERS = ORIGINAL_WIDTH_METERS * (rotatedImage.origHeight / rotatedImage.origWidth);

    const BOUNDING_WIDTH_METERS = ORIGINAL_WIDTH_METERS * cos + ORIGINAL_HEIGHT_METERS * sin;
    const BOUNDING_HEIGHT_METERS = ORIGINAL_WIDTH_METERS * sin + ORIGINAL_HEIGHT_METERS * cos;

    const halfLatOffset = (BOUNDING_HEIGHT_METERS / 2) / metersPerLat;
    const halfLngOffset = (BOUNDING_WIDTH_METERS / 2) / metersPerLng;

    const bounds = L.latLngBounds(
        [centerLat - halfLatOffset, centerLng - halfLngOffset],
        [centerLat + halfLatOffset, centerLng + halfLngOffset]
    );

    const CROP_ZOOM = 20;
    const isGlobalMap = isGlobal.value;

    const map = L.map('tactical-map', {
        center: bounds.getCenter(),
        zoom: isGlobalMap ? 16 : CROP_ZOOM,
        zoomControl: false,
        attributionControl: true,
        dragging: true,
        scrollWheelZoom: true,
        doubleClickZoom: true,
        touchZoom: true,
        rotate: !isGlobalMap,
        rotateControl: false,
        bearing: isGlobalMap ? 0 : Math.abs(ANGLE_DEGREES)
    });

    arenaBounds.value = bounds;
    rotatedMapUrl = rotatedImage.url;
    createSafetyPane(map);

    const tileLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        minZoom: 14,
        maxZoom: 19,
        attribution: '&copy; Esri'
    });
    globalTileLayer.value = tileLayer;

    const overlayLayer = L.imageOverlay(rotatedImage.url, bounds, {
        opacity: 1,
        interactive: false,
    });
    tacticalOverlayLayer.value = overlayLayer;

    if (isGlobalMap) {
        tileLayer.addTo(map);
    } else {
        overlayLayer.addTo(map);
    }

    const { gridGroup, shapesGroup, areasGroup, alertLineCoords } = createTacticalLayers();
    areaGuides.value = [alertLineCoords];
    // vai junto com as zonas (some no botão Zonas e no mapa global)
    measuresGroup.addTo(shapesGroup);
    gridLayerGroup.value = gridGroup;
    if (!isGlobalMap) {
        gridGroup.addTo(map);
    }

    map.on('dragend', () => {
        if (isGlobal.value) return;
        const center = map.getCenter();
        const clamped = clampCenter(center, bounds);
        if (!clamped.equals(center)) map.panTo(clamped);
    });

    requestAnimationFrame(() => {
        map.invalidateSize();

        if (!isGlobalMap) {
            const minZoomLevel = 19;
            const targetZoom = 20;

            initialBounds.value = bounds;
            initialZoom.value = targetZoom;

            map.setMinZoom(minZoomLevel);
            map.setMaxZoom(23);
            map.setView(bounds.getCenter(), targetZoom);

            map.on('zoomend zoomlevelschange', () => {
                updateZoomState();
            });
        } else {
            map.setMinZoom(16);
            map.setMaxZoom(19);
            initialBounds.value = bounds;
            initialZoom.value = 16;
            map.setView(bounds.getCenter(), 16);
            updateZoomState();

            map.on('zoomend zoomlevelschange', () => {
                updateZoomState();
            });
        }
    });

    // Camada das Áreas e Polilinhas Táticas
    polylinesLayerGroup.value = shapesGroup;
    if (!isGlobalMap) {
        shapesGroup.addTo(map);
    }

    areaLayer.value = areasGroup;
    mapInstance.value = map;
    // o espaço entre rótulos muda com o zoom e a rotação: reposiciona a metragem
    map.on('zoomend rotate', placeScreenMeasures);
    updateZoomState();
    MapAreaService.list().then((list) => { areas.value = list; });

    const opsGroup = L.layerGroup();
    opsGroup.addTo(map);
    operatorsLayerGroup.value = opsGroup;

    // Se showGlobalMap for true, obtém a localização atual do usuário para centralizar o mapa
    if (isGlobalMap && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const userLat = Number(pos.coords.latitude.toFixed(6));
                const userLng = Number(pos.coords.longitude.toFixed(6));
                const heading = pos.coords.heading || 0;

                lastKnownPos.value = { lat: userLat, lng: userLng, heading };
                map.setView([userLat, userLng], 17);

                // Só adiciona/atualiza o marcador se a transmissão ou simulação já estiver ativa
                if (operator.value?.$id && (isTransmitting.value || isSimulating.value)) {
                    updateOperatorMarker({
                        $id: operator.value.$id,
                        codename: operator.value.codename || 'Operador',
                        avatar: operator.value.avatar,
                        latitude: userLat,
                        longitude: userLng,
                        heading: heading,
                        is_online: true
                    });
                }
            },
            (err) => {
                console.warn('Erro ao obter localização atual do usuário:', err);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
        );
    }

    // Inicializa WebRTC P2P Tactical Peer Service
    if (operator.value?.$id) {
        TacticalPeerService.init(
            operator.value.$id,

            (payload) => {
                if (!canSeeOperator(payload.opId)) return;

                updateOperatorMarker({
                    $id: payload.opId,
                    codename: payload.codename,
                    avatar: payload.avatar,
                    latitude: payload.latitude,
                    longitude: payload.longitude,
                    heading: payload.heading,
                    is_online: payload.is_online,
                    is_medic: payload.is_medic,
                    is_dead: payload.is_dead,
                });

                if (payload.codename) {
                    const peerId = `airsoft-op-${payload.opId}`;
                    const existing = peerStatusMap.value.get(peerId);
                    if (!existing || existing.codename !== payload.codename) {
                        const state = existing?.state || 'connected';
                        peerStatusMap.value.set(peerId, { codename: payload.codename, state });
                        peerStatusMap.value = new Map(peerStatusMap.value);
                    }
                }
            },
            (chatPayload) => {
                receiveChatMessage(chatPayload);
            },
            handlePeerDisconnected,
            handlePeerReconnected,
            handlePeerStatus
        );

        peerWatchdogInterval = setInterval(() => {
            if (!operator.value?.$id) return;
            if (!isNetworkActive.value) return;

            if (!TacticalPeerService.isAlive()) {
                console.warn('[Tactical] Peer morreu inesperadamente, reinicializando...');
                TacticalPeerService.init(
                    operator.value.$id,
                    (payload) => {
                        if (!canSeeOperator(payload.opId)) return;

                        updateOperatorMarker({
                            $id: payload.opId,
                            codename: payload.codename,
                            avatar: payload.avatar,
                            latitude: payload.latitude,
                            longitude: payload.longitude,
                            heading: payload.heading,
                            is_online: payload.is_online,
                            is_medic: payload.is_medic,
                            is_dead: payload.is_dead
                        });

                        if (payload.codename) {
                            const peerId = `airsoft-op-${payload.opId}`;
                            const existing = peerStatusMap.value.get(peerId);
                            if (existing && existing.codename !== payload.codename) {
                                peerStatusMap.value.set(peerId, { ...existing, codename: payload.codename });
                                peerStatusMap.value = new Map(peerStatusMap.value);
                            }
                        }
                    },
                    (chatPayload) => {
                        receiveChatMessage(chatPayload);
                    },
                    handlePeerDisconnected,
                    handlePeerReconnected,
                    handlePeerStatus
                );
                connectToAllPeers();
            }
        }, 15000);
    }

    // Descoberta inicial + polling de malha P2P
    connectToAllPeers();
    meshInterval = setInterval(connectToAllPeers, 8000);

    // Heartbeat: mantém last_seen atualizado enquanto transmitindo/simulando
    heartbeatInterval = setInterval(() => {
        if (operator.value?.$id && (isTransmitting.value || isSimulating.value)) {
            OperatorService.heartbeat(operator.value.$id);
        }
    }, 20000);

    // Retransmite mensagens de chat sem ACK enquanto a malha estiver ativa.
    // Roda mesmo com o drawer fechado, pra não perder mensagens em trânsito.
    chatRetryInterval = setInterval(() => {
        if (isTransmitting.value || isSimulating.value) {
            TacticalPeerService.retryPendingMessages();
        }
    }, 4000);

    // Realtime: reage a operadores entrando/saindo online sem esperar o polling
    unsubscribeOnlineChanges = OperatorService.subscribeOnlineChanges((payload, event) => {
        if (!operator.value?.$id || payload.$id === operator.value.$id) return;

        if (event.endsWith('.update') && payload.is_online && canSeeOperator(payload.$id)) {
            TacticalPeerService.markOnline(payload.$id);
            TacticalPeerService.connectToPeer(payload.$id, payload.codename);
        }
    });

    document.addEventListener('fullscreenchange', handleFullscreenChange);
});

onBeforeUnmount(() => {
    document.removeEventListener('fullscreenchange', handleFullscreenChange);

    if (meshInterval) {
        clearInterval(meshInterval);
        meshInterval = null;
    }
    if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
    }
    if (chatRetryInterval) {
        clearInterval(chatRetryInterval);
        chatRetryInterval = null;
    }
    if (unsubscribeOnlineChanges) {
        unsubscribeOnlineChanges();
        unsubscribeOnlineChanges = null;
    }

    if (operator.value?.$id && (isTransmitting.value || isSimulating.value)) {
        OperatorService.setOnlineStatus(operator.value.$id, false);
    }

    TacticalPeerService.disconnect();
    if (peerWatchdogInterval) {
        clearInterval(peerWatchdogInterval);
        peerWatchdogInterval = null;
    }
    if (simulationInterval) {
        clearInterval(simulationInterval);
        simulationInterval = null;
    }
    if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
    }
    if (mapInstance.value) {
        mapInstance.value.remove();
    }
});
</script>

<style scoped>
.map-wrapper:fullscreen {
    z-index: 9999 !important;
    /* Na tela cheia, passa por cima de tudo */
    width: 100vw !important;
    height: 100vh !important;
    max-width: none !important;
    max-height: none !important;
    border-radius: 0 !important;
}

.map-wrapper:fullscreen .map-container {
    height: 100vh !important;
    border-radius: 0 !important;
}

.map-container {
    width: 100%;
    height: 400px;
    background-color: var(--p-surface-950);
    z-index: 0;
}

.map-controls {
    --p-button-sm-icon-only-width: 2.25rem;
    position: absolute;
    z-index: 1000;

    &.right {
        top: 1rem;
        right: 1rem;
        /* transmitindo são muitos botões: o que não couber na altura do mapa vira uma segunda coluna */
        max-height: calc(100% - 2rem);
        flex-wrap: wrap-reverse;
    }

    &.left {
        top: 1rem;
        left: 1rem;
    }
}

/* Popover "Camadas do mapa" dentro do mapa (appendTo="self"): o PrimeVue o posiciona com coordenadas da página, que aqui o
   jogam para fora do mapa; fica à esquerda da coluna de botões, sem a seta */
.map-controls.right :deep(.p-popover) {
    top: 0 !important;
    inset-inline-start: auto !important;
    right: calc(100% + 0.5rem);
    width: max-content; /* a coluna de botões é estreita: sem isto o texto quebra a cada palavra */
    margin: 0;

    &::before,
    &::after {
        display: none;
    }
}

.map-controls :deep(.p-button-icon) {
    font-size: 1rem;
}

:deep(.tactical-zone-tooltip-bare) {
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
    padding: 0 !important;
}

:deep(.tactical-rotated-box) {
    display: inline-block;
    text-align: center;
    background-color: color-mix(in srgb, var(--p-surface-950, #0d0d0d) 80%, transparent);
    border: 1px solid transparent;
    font-weight: bold;
    font-size: 0.5rem;
    padding: 0.125rem 0.25rem;
    border-radius: 0.25rem;
    transform: rotate(0deg);
    transform-origin: center center;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

:deep(.tactical-rotated-box.base) {
    font-size: 10px;
    padding: 0;
    width: 1.25rem;
    height: 1.25rem;
    display: flex;
    align-items: center;
    justify-content: center;

    &.base-a {
        background-color: var(--p-blue-500);
        border-color: var(--p-blue-700);
        color: var(--p-blue-50);
    }

    &.base-b {
        background-color: var(--p-yellow-500);
        border-color: var(--p-yellow-700);
        color: var(--p-yellow-50);
    }
}

:deep(.measure-label) {
    background-color: color-mix(in srgb, var(--color-exd-brand) 80%, transparent);
    color: var(--p-surface-0);
    font-size: 0.5rem;
    font-weight: 600;
    line-height: 1;
    padding: 0.0625rem 0.25rem;
    border-radius: 0.25rem;
    white-space: nowrap;
    text-align: center;

    &.main {
        border: 1px solid var(--color-exd-accent);
        font-size: 0.625rem;
        padding: 0.125rem 0.375rem;
    }
}

:deep(.zone-forbidden) {
    color: var(--p-yellow-500);
    font-weight: bold;
    font-size: 0.6rem;
}

:deep(.tactical-op-marker) {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
}

:deep(.op-pulse:not(.medic):not(.dead)) {
    position: absolute;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--p-yellow-500) 60%, transparent);
    box-shadow: 0 0 8px var(--p-yellow-700);
    animation: radar-pulse 2s infinite ease-out;
    pointer-events: none;
    z-index: 1;
}

@keyframes radar-pulse {
    0% {
        transform: translateX(-50%) scale(1);
        opacity: 0.9;
    }

    100% {
        transform: translateX(-50%) scale(2.2);
        opacity: 0;
    }
}

:deep(.op-avatar-circle) {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid var(--p-yellow-500);
    overflow: hidden;
    background: var(--p-surface-950);
    z-index: 2;
    box-shadow: 0 0 10px var(--p-yellow-600), inset 0 0 4px var(--p-surface-950);
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
}

/* =========================================
   STATUS: MEDIC 
========================================= */
:deep(.op-avatar-circle.medic) {
    border-color: var(--p-red-500);
    box-shadow: none;
}

:deep(.op-avatar-circle.dead) {
    border-color: var(--p-surface-950);
    box-shadow: none;
}

/* Overlay do Médico criado por cima da imagem */
:deep(.op-avatar-circle.medic::after),
:deep(.op-avatar-circle.dead::after) {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-image:
        linear-gradient(var(--p-red-500), var(--p-red-500)),
        linear-gradient(var(--p-red-500), var(--p-red-500));
    background-size: 4px 14px, 14px 4px;
    background-position: center;
    background-repeat: no-repeat;
}

:deep(.op-avatar-circle.medic::after) {
    background-color: var(--p-surface-50);
}

/* 3. Regra ESPECÍFICA para o Morto (Gira o ::after em 45º e aplica o fundo escuro) */
:deep(.op-avatar-circle.dead::after) {
    background-color: var(--p-surface-950);
    transform: rotate(45deg);
}

/* =========================================
   ELEMENTOS INTERNOS E LABEL
========================================= */
:deep(.op-avatar-img) {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
}

:deep(.op-label) {
    background-color: color-mix(in srgb, var(--p-surface-950, #0d0d0d) 80%, transparent);
    border: 1px solid var(--p-yellow-500);
    color: var(--p-yellow-50);
    font-weight: bold;
    font-size: 0.5rem;
    padding: 0.125rem 0.5rem;
    border-radius: 0.25rem;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
    z-index: 1;
    margin-top: 0.25rem;
    text-transform: uppercase;
}

:deep(.op-pulse.team-blue:not(.medic):not(.dead)) {
    background: color-mix(in srgb, var(--p-blue-500) 60%, transparent);
    box-shadow: 0 0 8px var(--p-blue-700);
}

:deep(.op-avatar-circle.team-blue) {
    border-color: var(--p-blue-500);
    box-shadow: 0 0 10px var(--p-blue-600), inset 0 0 4px var(--p-surface-950);
}

:deep(.op-label.team-blue) {
    border-color: var(--p-blue-500);
    color: var(--p-blue-50);
}

:deep(.op-pulse.team-yellow:not(.medic):not(.dead)) {
    background: color-mix(in srgb, var(--p-yellow-500) 60%, transparent);
    box-shadow: 0 0 8px var(--p-yellow-700);
}

:deep(.op-avatar-circle.team-yellow) {
    border-color: var(--p-yellow-500);
    box-shadow: 0 0 10px var(--p-yellow-600), inset 0 0 4px var(--p-surface-950);
}

:deep(.op-label.team-yellow) {
    border-color: var(--p-yellow-500);
    color: var(--p-yellow-50);
}

:deep(.op-pulse.team-ranger:not(.medic):not(.dead)) {
    background: color-mix(in srgb, var(--p-green-500) 60%, transparent);
    box-shadow: 0 0 8px var(--p-green-700);
}

:deep(.op-avatar-circle.team-ranger) {
    border-color: var(--p-green-500);
    box-shadow: 0 0 10px var(--p-green-600), inset 0 0 4px var(--p-surface-950);
}

:deep(.op-label.team-ranger) {
    border-color: var(--p-green-500);
    color: var(--p-green-50);
}

.hide-op-labels :deep(.op-label),
.map-wrapper.hide-op-labels :deep(.op-label),
:deep(.hide-op-labels .op-label) {
    display: none !important;
}

/* camadas do menu "Camadas do mapa" (a linha de alerta e "ZONA PROIBIDA" não têm essas classes) */
.hide-drawings :deep(.map-area-shape),
.hide-labels :deep(.map-area-label) {
    display: none;
}

:deep(.grid-label) {
    color: var(--p-surface-0);
    /* 10px: o gridPad do download e o afastamento de 12px da grade contam com este tamanho */
    font-size: 0.625rem;
    font-weight: 700;
    line-height: 1;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}
</style>

<style>
/* =========================================
   ESTILIZAÇÃO GLOBAL DO CHAT TÁTICO P2P (MODO CLARO)
========================================= */

.tactical-chat-drawer .p-drawer-header {
    background-color: var(--p-surface-0);
    border-bottom: 1px solid var(--p-gray-100);
    padding: 1rem;
    color: var(--p-text-primary);
}

.tactical-chat-drawer .p-drawer-header .p-drawer-close-button {
    color: var(--p-text-secondary);
    background: transparent;
    border-radius: 50%;
}

.tactical-chat-drawer .p-drawer-header .p-drawer-close-button:hover {
    color: var(--p-text-primary);
    background: var(--p-surface-100);
}

.tactical-chat-drawer .p-drawer-content {
    background-color: var(--p-surface-0);
    color: var(--p-text-primary);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    height: calc(100% - 4.5rem);
}

/* Bolhas de Mensagem Táticas (Modo Claro) */

.chat-bubble-incoming {
    background-color: var(--p-slate-100);
    border: 1px solid var(--p-slate-400);
    color: var(--p-surface-800);
}

.chat-bubble-self {
    background: var(--p-amber-100);
    border: 1px solid var(--p-amber-400);
    color: var(--p-amber-800);
}

.chat-bubble-callout {
    background: var(--p-red-100);
    border: 1px solid var(--p-red-400);
    color: var(--p-red-800);
}

/* Botões de Alerta Rápido em Grid */

.status-connected {
    background: var(--p-green-500);
    box-shadow: 0 0 4px var(--p-green-500);
}

.status-unstable {
    background: var(--p-yellow-500);
    box-shadow: 0 0 4px var(--p-yellow-500);
}

.status-reconnecting {
    background: var(--p-orange-500);
    animation: peer-blink 1s infinite;
}

.status-disconnected {
    background: var(--p-red-500);
}

@keyframes peer-blink {

    0%,
    100% {
        opacity: 1;
    }

    50% {
        opacity: 0.3;
    }
}

/* travado: o dedo rola a página, mas a pinça não amplia nada por cima do mapa */
.map-wrapper.map-locked #tactical-map {
    touch-action: pan-x pan-y;
}
</style>
